/**
 * BidCompAI — MongoDB Connection (Mongoose)
 *
 * Options:
 *   family: 4               — force IPv4 so Node doesn't hang on mobile IPv6 routes
 *   serverSelectionTimeoutMS — fail fast with a clear error instead of hanging 30 s
 */

const mongoose = require('mongoose');

async function connectDB() {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      family:                    4,      // IPv4 only — prevents mobile hotspot IPv6 hangs
      serverSelectionTimeoutMS:  10000,  // fail after 10 s with a clear error
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (err) {
    console.error('❌ MongoDB Connection Error:', err.message);

    // Give a specific hint for the most common mobile-network failure
    if (err.message && err.message.includes('querySrv')) {
      console.error(
        '   Hint: DNS SRV lookup failed. This usually happens on mobile hotspots.\n' +
        '   dns.setServers([\'8.8.8.8\',\'1.1.1.1\']) is set in index.js — make sure\n' +
        '   the device has internet access and try again.'
      );
    }

    // Exit with failure — the app cannot operate without a database
    process.exit(1);
  }
}

// Log reconnection / disconnection events
mongoose.connection.on('disconnected', () => {
  console.warn('⚠️  MongoDB disconnected');
});
mongoose.connection.on('reconnected', () => {
  console.log('✅ MongoDB reconnected');
});

module.exports = connectDB;
