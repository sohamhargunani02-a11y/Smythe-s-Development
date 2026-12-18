const mongoose = require('mongoose');

const DEFAULT_PREFIX = process.env.DEFAULT_PREFIX || ',';
const prefixCache = new Map(); // guildId -> prefix string

function getCollection() {
  const db = mongoose.connection?.db;
  if (!db) return null;
  return db.collection('guildconfigs');
}

async function loadPrefixesFromMongo() {
  prefixCache.clear();
  const collection = getCollection();
  if (!collection) {
    console.warn('[PrefixStore]: MongoDB database handle not ready yet; using default prefix:', DEFAULT_PREFIX);
    return prefixCache;
  }

  try {
    const docs = await collection.find({}).toArray();
    for (const doc of docs) {
      const guildId = doc?.guildId || doc?._id;
      const prefix = doc?.prefix || doc?.settings?.prefix;
      if (guildId && typeof prefix === 'string' && prefix.trim().length > 0) {
        prefixCache.set(String(guildId), prefix.trim());
      }
    }
    console.log(`✅ Loaded ${prefixCache.size} guild prefixes from MongoDB`);
  } catch (err) {
    console.error('[PrefixStore]: Failed to load prefixes from MongoDB:', err);
  }

  return prefixCache;
}

function getPrefix(guildId) {
  if (!guildId) return DEFAULT_PREFIX;
  return prefixCache.get(String(guildId)) || DEFAULT_PREFIX;
}

async function setPrefix(guildId, newPrefix) {
  if (!guildId) throw new Error('Missing guildId');
  const cleanPrefix = String(newPrefix || '').trim();
  if (!cleanPrefix || cleanPrefix.length > 10) {
    throw new Error('Prefix must be between 1 and 10 characters');
  }

  const id = String(guildId);
  prefixCache.set(id, cleanPrefix);

  const collection = getCollection();
  if (collection) {
    await collection.updateOne(
      { guildId: id },
      {
        $set: {
          guildId: id,
          prefix: cleanPrefix,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
  }

  return cleanPrefix;
}

async function resetPrefix(guildId) {
  if (!guildId) throw new Error('Missing guildId');
  const id = String(guildId);
  prefixCache.delete(id);

  const collection = getCollection();
  if (collection) {
    await collection.updateOne(
      { guildId: id },
      {
        $unset: { prefix: '' },
        $set: { updatedAt: new Date() }
      }
    );
  }

  return DEFAULT_PREFIX;
}

module.exports = {
  DEFAULT_PREFIX,
  loadPrefixesFromMongo,
  getPrefix,
  setPrefix,
  resetPrefix
};