const Parser = require('rss-parser');
const config = require('../config');
const logger = require('../utils/logger');
const storage = require('./storageService');
const discord = require('./discordService');

const MODULE = 'YouTubeRSS';
const parser = new Parser({
  timeout: 15000,
  customFields: {
    item: ['yt:videoId', 'published']
  }
});

/**
 * Evalúa si el título del vídeo corresponde a un Tráiler / Gameplay / Revelación
 * relevante (sin palabras excluidas y, con survivalFocus activo, orientado a Survival/PvE/PC).
 */
function isRelevantTrailer(title = '') {
  const lower = title.toLowerCase();

  const hasExcluded = config.youtubeFilters.excludeKeywords.some((word) =>
    lower.includes(word.toLowerCase())
  );
  if (hasExcluded) return false;

  const hasIncluded = config.youtubeFilters.includeKeywords.some((word) =>
    lower.includes(word.toLowerCase())
  );
  if (!hasIncluded) return false;

  if (config.youtubeFilters.survivalFocus) {
    const focusList = config.youtubeFilters.focusKeywords || [];
    return focusList.some((word) => lower.includes(word.toLowerCase()));
  }

  return true;
}

/**
 * Normaliza el título para deduplicar el mismo tráiler publicado en varios canales.
 */
function normalizeTrailerKey(title = '') {
  return String(title)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(
      /\b(official|oficial|trailer|tráiler|teaser|gameplay|reveal|launch|story|cinematic|announcement|world premiere|4k|60fps|hd|pc|ps5|xbox|nintendo|switch|espanol|spanish|subtitulado|en|de|del|la|el|y|the|of|a)\b/g,
      ' '
    )
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 6)
    .join(' ');
}

/**
 * Resuelve la URL del feed RSS nativo de YouTube para un canal.
 * Soporta `channelId` directo ("UC..."), `handle` ("@Canal") con resolución automática y caché, o `user`.
 */
async function resolveChannelFeedUrl(channel) {
  if (channel.channelId) {
    return `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`;
  }

  if (channel.handle) {
    const cleanHandle = channel.handle.startsWith('@') ? channel.handle : `@${channel.handle}`;
    const cachedId = await storage.getCachedChannelId(cleanHandle);
    if (cachedId) {
      return `https://www.youtube.com/feeds/videos.xml?channel_id=${cachedId}`;
    }

    try {
      const response = await fetch(`https://www.youtube.com/${cleanHandle}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
          Cookie: 'CONSENT=YES+cb.20230531-07-p0.es+FX+999'
        }
      });

      if (response.ok) {
        const html = await response.text();
        const rssMatch =
          html.match(/feeds\/videos\.xml\?channel_id=(UC[a-zA-Z0-9_-]{22})/) ||
          html.match(/"externalId":"(UC[a-zA-Z0-9_-]{22})"/) ||
          html.match(/<meta itemprop="identifier" content="(UC[a-zA-Z0-9_-]{22})"/);

        if (rssMatch && rssMatch[1]) {
          const resolvedId = rssMatch[1];
          await storage.setCachedChannelId(cleanHandle, resolvedId);
          logger.info(MODULE, `ID de canal resuelto y guardado en caché para ${cleanHandle}: ${resolvedId}`);
          return `https://www.youtube.com/feeds/videos.xml?channel_id=${resolvedId}`;
        }
      }
    } catch (err) {
      logger.warn(MODULE, `No se pudo resolver automáticamente el handle ${cleanHandle}, probando alternativa...`);
    }
  }

  if (channel.user) {
    return `https://www.youtube.com/feeds/videos.xml?user=${channel.user}`;
  }

  return null;
}

/**
 * Recorre los canales de YouTube configurados mediante su feed RSS nativo.
 */
async function checkYouTubeTrailers() {
  logger.info(MODULE, `Revisando feeds RSS de ${config.youtubeChannels.length} canales filtrados...`);
  const isFirstRun = await storage.isCategoryEmpty('youtube');
  const maxPerRun = config.digest.enabled
    ? config.digest.maxTrailersPerRun
    : Number.POSITIVE_INFINITY;
  const pendingVideos = [];
  const duplicateIdsToMark = [];
  const seenKeys = new Set();
  let totalSent = 0;

  for (const channel of config.youtubeChannels) {
    const feedUrl = await resolveChannelFeedUrl(channel);
    if (!feedUrl) {
      logger.warn(MODULE, `No se pudo determinar la URL RSS para el canal ${channel.name}`);
      continue;
    }

    try {
      const feed = await parser.parseURL(feedUrl);
      const items = (feed.items || []).slice(0, 10);

      for (const item of items) {
        const videoId = item['yt:videoId'] || item.id || item.link;
        if (!videoId) continue;

        if (item.link && item.link.includes('/shorts/')) continue;

        if (!isRelevantTrailer(item.title)) continue;

        const alreadyNotified = await storage.has('youtube', videoId);
        if (alreadyNotified) continue;

        const dedupKey = normalizeTrailerKey(item.title);
        if (dedupKey && seenKeys.has(dedupKey)) {
          duplicateIdsToMark.push({ id: videoId, title: item.title });
          logger.info(MODULE, `[Deduplicado] Tráiler repetido en ${channel.name}: ${item.title}`);
          continue;
        }
        if (dedupKey) seenKeys.add(dedupKey);

        const shouldSilentSeed =
          isFirstRun &&
          config.startup.seedOnFirstRun &&
          pendingVideos.length >= config.startup.firstRunMaxAlerts;

        if (shouldSilentSeed) {
          await storage.markAsNotified('youtube', videoId, item.title);
          logger.info(MODULE, `[Semilla inicial] Registrado sin spamear (${channel.name}): ${item.title}`);
          continue;
        }

        if (pendingVideos.length >= maxPerRun) {
          duplicateIdsToMark.push({ id: videoId, title: item.title });
          logger.info(MODULE, `[Tope anti-spam] Archivado sin enviar (${channel.name}): ${item.title}`);
          continue;
        }

        pendingVideos.push({
          id: videoId,
          title: item.title,
          url: item.link || `https://www.youtube.com/watch?v=${videoId}`,
          publishedAt: item.pubDate || item.isoDate || item.published,
          channelName: channel.name,
          channelIcon: channel.icon
        });
      }
    } catch (err) {
      logger.error(MODULE, `Error leyendo RSS del canal ${channel.name}`, err);
    }
  }

  if (pendingVideos.length > 0) {
    if (config.digest.enabled) {
      logger.info(MODULE, `Enviando resumen curado de tráilers (${pendingVideos.length})...`);
      const sent = await discord.sendTrailersDigest(pendingVideos);
      if (sent) {
        for (const videoData of pendingVideos) {
          await storage.markAsNotified('youtube', videoData.id, videoData.title);
        }
        for (const dup of duplicateIdsToMark) {
          await storage.markAsNotified('youtube', dup.id, dup.title);
        }
        totalSent = pendingVideos.length;
        logger.success(MODULE, `Resumen de tráilers enviado (${totalSent}).`);
      }
    } else {
      for (const videoData of pendingVideos) {
        logger.info(MODULE, `Nuevo tráiler en ${videoData.channelName}: "${videoData.title}". Enviando alerta...`);
        const sent = await discord.sendTrailerAlert(videoData);
        if (sent) {
          await storage.markAsNotified('youtube', videoData.id, videoData.title);
          totalSent++;
          logger.success(MODULE, `Tráiler notificado (${videoData.channelName}): "${videoData.title}"`);
        }
      }
      for (const dup of duplicateIdsToMark) {
        await storage.markAsNotified('youtube', dup.id, dup.title);
      }
    }
  }

  if (totalSent === 0) {
    logger.info(MODULE, 'Revisión RSS completada (0 tráilers nuevos).');
  }
}

module.exports = {
  checkYouTubeTrailers,
  isRelevantTrailer,
  normalizeTrailerKey
};
