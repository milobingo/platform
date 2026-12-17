/** Local encryption only. Reads already authorized private files, emits only
 * authenticated ciphertext for the receiving machine's ephemeral public key.
 * It never opens a network connection or displays source bytes/credentials. */
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {basename,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes,generateKeyPairSync,createPublicKey,diffieHellman,createCipheriv,createHash} from 'node:crypto';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
export async function encryptV51PrivateTransfer(files,publicKey){
 check(Array.isArray(files)&&files.length>=1&&files.length<=8&&typeof publicKey==='string'&&publicKey.length<=256,'v51_transfer_inputs');const payload={version:1,files:[]};let size=0;
 for(const name of files){check(typeof name==='string'&&name.startsWith('/')&&resolve(name)===name&&!name.includes('\0'),'v51_transfer_path');const f=await open(name,constants.O_RDONLY|constants.O_NOFOLLOW);let bytes;try{const s=await f.stat();check(s.isFile()&&s.nlink===1&&s.uid===process.getuid()&&(s.mode&0o777)===0o600&&s.size>0&&s.size<=1048576,'v51_transfer_private_file');bytes=await f.readFile();}finally{await f.close();}size+=bytes.length;check(size<=1048576&&!payload.files.some(v=>v.name===basename(name)),'v51_transfer_payload');payload.files.push({name:basename(name),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64')});}
 const target=createPublicKey({key:Buffer.from(publicKey,'base64'),format:'der',type:'spki'});check(target.asymmetricKeyType==='x25519','v51_transfer_key');const ephemeral=generateKeyPairSync('x25519'),key=createHash('sha256').update(diffieHellman({privateKey:ephemeral.privateKey,publicKey:target})).digest(),iv=randomBytes(12),plaintext=Buffer.from(JSON.stringify(payload)),cipher=createCipheriv('aes-256-gcm',key,iv),ciphertext=Buffer.concat([cipher.update(plaintext),cipher.final()]);
 return {version:1,algorithm:'x25519-sha256-aes256gcm',ephemeralPublicKey:ephemeral.publicKey.export({format:'der',type:'spki'}).toString('base64'),iv:iv.toString('base64'),ciphertext:ciphertext.toString('base64'),tag:cipher.getAuthTag().toString('base64'),plaintextSha256:createHash('sha256').update(plaintext).digest('hex')};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{check(process.argv.length>=4,'v51_transfer_usage');process.stdout.write(JSON.stringify(await encryptV51PrivateTransfer(process.argv.slice(3),process.argv[2]))+'\n');}catch{process.stderr.write(JSON.stringify({version:1,encrypted:false,code:'v51_transfer_refused',plaintextPrinted:false})+'\n');process.exitCode=1;}}
