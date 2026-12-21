'use strict';

/*
 * Vercel serverless entry point.
 * server.js already exports the Express app and only calls listen()
 * when run directly, so local/Render behaviour is unchanged.
 * All routes (/, /q/:code, /r/:code, /health, static assets) are
 * rewritten to this function by vercel.json.
 */

module.exports = require('../server').app;
