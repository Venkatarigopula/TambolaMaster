const fs=require('node:fs');
fs.mkdirSync('www',{recursive:true});
for(const file of ['index.html','style.css','script.js','manifest.json','service-worker.js','assets'])
  fs.cpSync(file,'www/'+file,{recursive:true});
