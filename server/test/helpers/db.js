import mongoose from 'mongoose';
import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {load} from '../../../catalogue/src/io.mjs';
import {Recipe, Ingredient, Product, ImageAsset} from '../../../catalogue/src/models.mjs';
import {connectDb, disconnectDb} from '../../src/db.js';

let replSet;

export async function startDb() {
  replSet = await MongoMemoryReplSet.create({replSet: {count: 1, storageEngine: 'wiredTiger'}});
  await connectDb(replSet.getUri(), 'cooked_test');
}

export async function seedCatalogue() {
  const data = load();
  for (const [Model, rows] of [[Recipe, data.recipes], [Ingredient, data.ingredients], [Product, data.products], [ImageAsset, data.images]]) {
    await Model.collection.insertMany(rows);
  }
}

export async function stopDb() {
  await mongoose.connection.dropDatabase();
  await disconnectDb();
  await replSet.stop();
}
