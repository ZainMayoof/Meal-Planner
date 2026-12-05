import mongoose from 'mongoose';
import {load} from '../src/io.mjs';
import {validateCatalogue} from '../src/validation.mjs';
import {Recipe,Ingredient,Product,ImageAsset} from '../src/models.mjs';
const data=load();
const errors=validateCatalogue(data,{ready:true});
if(errors.length){console.error(`Seed blocked: ${errors.length} readiness issues. Run npm run validate -- --ready.`);process.exitCode=1;}
else if(!process.argv.includes('--apply')) console.log('Dry run passed. No database connection opened.');
else if(!process.env.MONGODB_URI || !process.env.MONGODB_DB) {console.error('Set MONGODB_URI and MONGODB_DB explicitly.');process.exitCode=1;}
else {
 try {
  for(const [Model,rows] of [[Ingredient,data.ingredients],[Product,data.products],[ImageAsset,data.images],[Recipe,data.recipes]]) for(const row of rows) await new Model(row).validate();
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB,serverSelectionTimeoutMS:10000});
  const session=await mongoose.startSession();
  try {await session.withTransaction(async()=>{
   for(const [Model,rows] of [[Ingredient,data.ingredients],[Product,data.products],[ImageAsset,data.images],[Recipe,data.recipes]]) await Model.bulkWrite(rows.map(row=>({replaceOne:{filter:{id:row.id},replacement:row,upsert:true}})),{session});
  });} finally {await session.endSession();}
  console.log('Catalogue upserted. Existing unrelated documents preserved.');
 }catch{console.error('Seed failed; check database access and transaction support. Connection details withheld.');process.exitCode=1;}
 finally {await mongoose.disconnect();}
}
