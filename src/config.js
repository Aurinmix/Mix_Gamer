const path = require('path');
require('dotenv').config();

module.exports = {
  webhooks: {
    freeGames: process.env.DISCORD_WEBHOOK_FREE_GAMES || '',
    trailers: process.env.DISCORD_WEBHOOK_TRAILERS || ''
  },

  roles: {
    freeGames: process.env.ROLE_ID_FREE_GAMES || '',
    trailers: process.env.ROLE_ID_TRAILERS || ''
  },

  epic: {
    country: process.env.EPIC_COUNTRY || 'ES',
    locale: process.env.EPIC_LOCALE || 'es-ES'
  },

  digest: {
    enabled: process.env.DISCORD_DIGEST_MODE !== 'false',
    maxFreeGamesPerRun: parseInt(process.env.MAX_FREE_GAMES_PER_RUN || '6', 10),
    maxTrailersPerRun: parseInt(process.env.MAX_TRAILERS_PER_RUN || '5', 10)
  },

  gamerpower: {
    includeDlcs: process.env.INCLUDE_FREE_DLCS === 'true',
    includeItchIo: process.env.GAMERPOWER_INCLUDE_ITCHIO === 'true',
    allowedPlatforms:
      process.env.GAMERPOWER_INCLUDE_ITCHIO === 'true'
        ? ['steam', 'gog', 'itch.io']
        : ['steam', 'gog']
  },

  startup: {
    seedOnFirstRun: process.env.SEED_ON_FIRST_RUN !== 'false',
    firstRunMaxAlerts: parseInt(process.env.FIRST_RUN_MAX_ALERTS_PER_SOURCE || '2', 10),
    runOnStartup: process.env.RUN_ON_STARTUP !== 'false'
  },

  schedule: {
    timezone: process.env.TIMEZONE || 'Europe/Madrid',
    epic: process.env.CRON_EPIC || '0 12,19 * * *',
    gamerpower: process.env.CRON_GAMERPOWER || '5 12,19 * * *',
    youtube: process.env.CRON_YOUTUBE || '10 12,19 * * *'
  },

  storage: {
    filePath: path.join(__dirname, '..', 'data', 'history.json'),
    retentionDays: 90
  },

  // Paleta de colores hexadecimal decimal para Discord Embeds
  colors: {
    epic: 0x2F2D2E,       // Gris oscuro / Negro Epic Games
    steam: 0x1B2838,      // Azul oscuro Steam
    gog: 0x86328A,        // Morado GOG
    itchio: 0xFA5C5C,     // Coral itch.io
    youtube: 0xFF0000,    // Rojo YouTube
    default: 0x5865F2     // Blurple Discord
  },

  // Selección limpia sin duplicados EN/ES, enfocada en PC/ES y grandes eventos
  // Soporta tanto `channelId` ("UC...") como `handle` ("@Canal") o `user`
  youtubeChannels: [
    { name: 'Vandal', channelId: 'UCmb0LnmFYceH7toqgmUTJDA', handle: '@VandalOnline', icon: '🎮' },
    { name: '3DJuegos', handle: '@3djuegos', user: '3djuegos', icon: '🔥' },
    { name: 'The Game Awards', channelId: 'UCaWd5_7JhbQBe4dknZhsHJg', icon: '🏆' },
    { name: 'IGN', channelId: 'UCKy1dAqELo0zrOtPkf0eTMw', icon: '🎬' }
  ],

  // Filtro de palabras clave para Tráilers Survival/PvE/PC y grandes revelaciones
  youtubeFilters: {
    survivalFocus: process.env.MIXWORLDS_SURVIVAL_FOCUS !== 'false',
    focusKeywords: [
      'ark',
      'v rising',
      'enshrouded',
      'hytale',
      'palworld',
      'dune',
      'conan',
      'no man\'s sky',
      '7 days to die',
      'subnautica',
      'valheim',
      'soulmask',
      'once human',
      'grounded',
      'survival',
      'supervivencia',
      'pve',
      'co-op',
      'coop',
      'cooperativo',
      'sandbox',
      'base building',
      'mundo abierto',
      'open world',
      'world premiere',
      'summer game fest',
      'game awards',
      'pc gaming show'
    ],
    includeKeywords: [
      'trailer',
      'tráiler',
      'teaser',
      'gameplay',
      'reveal',
      'revelación',
      'announce',
      'announcement',
      'tráiler de anuncio',
      'tráiler oficial',
      'tráiler de lanzamiento',
      'tráiler de historia',
      'cinematic',
      'cinemática',
      'launch trailer',
      'story trailer',
      'world premiere',
      'first look',
      'primer vistazo'
    ],
    excludeKeywords: [
      '#shorts',
      'podcast',
      'daily fix',
      'review',
      'análisis',
      'analisis',
      'opinión',
      'opinion',
      'debate',
      'charla',
      'directo',
      'resumen',
      'sorteo',
      'guía',
      'guia',
      'trucos',
      'unboxing',
      'tier list',
      'react',
      'reaction',
      'reacción',
      'cosplay',
      'walkthrough part',
      'let\'s play'
    ]
  }
};
