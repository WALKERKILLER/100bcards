import { randomInt } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { CAPTCHA_LENGTH } from '../src/core/account-contract';

const ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const GLYPHS:Record<string,string>={
  '2':'01110100010000100010001000100011111','3':'11110000010000101110000010000111110',
  '4':'00010001100101010010111110001000010','5':'11111100001000011110000010000111110',
  '6':'01110100001000011110100011000101110','7':'11111000010001000100010000100001000',
  '8':'01110100011000101110100011000101110','9':'01110100011000101111000010000101110',
  A:'01110100011000111111100011000110001',B:'11110100011000111110100011000111110',
  C:'01111100001000010000100001000001111',D:'11110100011000110001100011000111110',
  E:'11111100001000011110100001000011111',F:'11111100001000011110100001000010000',
  G:'01111100001000010111100011000101111',H:'10001100011000111111100011000110001',
  J:'00111000100001000010100101001001100',K:'10001100101010011000101001001010001',
  L:'10000100001000010000100001000011111',M:'10001110111010110101100011000110001',
  N:'10001110011010110011100011000110001',P:'11110100011000111110100001000010000',
  Q:'01110100011000110001101011001001101',R:'11110100011000111110101001001010001',
  S:'01111100001000001110000010000111110',T:'11111001000010000100001000010000100',
  U:'10001100011000110001100011000101110',V:'10001100011000110001100010101000100',
  W:'10001100011000110101101011101110001',X:'10001100010101000100010101000110001',
  Y:'10001100010101000100001000010000100',Z:'11111000010001000100010001000011111',
};
const crcTable=Array.from({length:256},(_,i)=>{
  let n=i;for(let bit=0;bit<8;bit++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;
});
function chunk(type:string,data:Buffer) {
  const name=Buffer.from(type),body=Buffer.concat([name,data]),out=Buffer.alloc(data.length+12);
  out.writeUInt32BE(data.length);body.copy(out,4);
  let crc=0xffffffff;for(const byte of body)crc=crcTable[(crc^byte)&255]^(crc>>>8);
  out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4);return out;
}
export function captchaImage(answer:string) {
  const width=180,height=64,stride=width*3+1,pixels=Buffer.alloc(stride*height);
  const paint=(x:number,y:number,color:number[])=>{
    x=Math.round(x);y=Math.round(y);if(x<0||x>=width||y<0||y>=height)return;
    const offset=y*stride+1+x*3;for(let c=0;c<3;c++)pixels[offset+c]=color[c];
  };
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)paint(x,y,[249,243,229]);
  for(let i=0;i<answer.length;i++){
    const glyph=GLYPHS[answer[i]];if(!glyph)throw new Error('Unsupported CAPTCHA glyph');
    const top=16+randomInt(-3,4),skew=randomInt(-4,5)/10,ink=[randomInt(35,80),randomInt(35,70),randomInt(40,80)];
    for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(glyph[y*5+x]==='1'){
      for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)paint(14+i*31+x*4+dx+(y-3)*skew,top+y*4+dy,ink);
    }
  }
  for(let i=0;i<3;i++){
    const phase=randomInt(20),base=12+randomInt(40);
    for(let x=0;x<width;x++)paint(x,base+Math.sin((x+phase)/22)*5,[176,153,114]);
  }
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
export function createCaptcha() {
  const answer=Array.from({length:CAPTCHA_LENGTH},()=>ALPHABET[randomInt(ALPHABET.length)]).join('');
  return {answer,image:captchaImage(answer)};
}
