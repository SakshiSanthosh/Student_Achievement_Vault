import fs from 'fs';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';

const rootSampleDir = path.resolve('..', 'sample');
const publicSampleDir = path.resolve('public', 'sample');

const width = 1000;
const height = 700;
const canvas = createCanvas(width, height);
const ctx = canvas.getContext('2d');

// Background
ctx.fillStyle = '#FCFAF8';
ctx.fillRect(0, 0, width, height);

// Borders
ctx.strokeStyle = '#8B1A3A';
ctx.lineWidth = 10;
ctx.strokeRect(30, 30, width - 60, height - 60);

ctx.strokeStyle = '#D4AF37';
ctx.lineWidth = 2.5;
ctx.setLineDash([8, 6]);
ctx.strokeRect(48, 48, width - 96, height - 96);
ctx.setLineDash([]);

// Header
ctx.fillStyle = '#8B1A3A';
ctx.font = 'bold 22px serif';
ctx.textAlign = 'center';
ctx.fillText('MINISTRY OF EDUCATION & AICTE', width / 2, 95);

ctx.fillStyle = '#64748B';
ctx.font = '15px sans-serif';
ctx.fillText('Government of India Innovation Cell', width / 2, 125);

ctx.fillStyle = '#0B2545';
ctx.font = 'bold 18px sans-serif';
ctx.fillText('SMART INDIA HACKATHON 2024 - NATIONAL LEVEL', width / 2, 160);

// Certificate Title
ctx.fillStyle = '#8B1A3A';
ctx.font = 'bold italic 38px serif';
ctx.fillText('Certificate of Achievement', width / 2, 225);

ctx.fillStyle = '#64748B';
ctx.font = '15px sans-serif';
ctx.fillText('THIS IS TO CERTIFY THAT', width / 2, 270);

// Recipient Name
ctx.fillStyle = '#1A181B';
ctx.font = 'bold 36px serif';
ctx.fillText('Aditi Rao', width / 2, 325);

ctx.strokeStyle = '#C00000';
ctx.lineWidth = 2;
ctx.beginPath();
ctx.moveTo(width / 2 - 200, 342);
ctx.lineTo(width / 2 + 200, 342);
ctx.stroke();

// Body
ctx.fillStyle = '#334155';
ctx.font = '18px sans-serif';
ctx.fillText('has secured First Place in the National Level Hackathon', width / 2, 395);

ctx.fillStyle = '#0B2545';
ctx.font = 'bold 26px sans-serif';
ctx.fillText('"Smart India Hackathon 2024"', width / 2, 440);

ctx.fillStyle = '#64748B';
ctx.font = '16px sans-serif';
ctx.fillText('under the category of Technical Software Edition held on 12-09-2024', width / 2, 480);

// Seal
ctx.fillStyle = '#FEF3C7';
ctx.strokeStyle = '#D4AF37';
ctx.lineWidth = 3;
ctx.beginPath();
ctx.arc(width / 2, 550, 40, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();

ctx.fillStyle = '#8B1A3A';
ctx.font = 'bold 12px serif';
ctx.fillText('OFFICIAL', width / 2, 545);
ctx.fillText('WINNER', width / 2, 562);

// Signatures
ctx.strokeStyle = '#475569';
ctx.lineWidth = 1.5;
ctx.beginPath();
ctx.moveTo(150, 600);
ctx.lineTo(320, 600);
ctx.stroke();

ctx.fillStyle = '#334155';
ctx.font = 'bold 14px sans-serif';
ctx.fillText('Chief Innovation Officer', 235, 622);
ctx.fillStyle = '#64748B';
ctx.font = '12px sans-serif';
ctx.fillText('AICTE, New Delhi', 235, 640);

ctx.beginPath();
ctx.moveTo(width - 320, 600);
ctx.lineTo(width - 150, 600);
ctx.stroke();

ctx.fillStyle = '#334155';
ctx.font = 'bold 14px sans-serif';
ctx.fillText('Organizing Chairman', width - 235, 622);
ctx.fillStyle = '#64748B';
ctx.font = '12px sans-serif';
ctx.fillText('Smart India Hackathon 2024', width - 235, 640);

const pngBuffer = canvas.toBuffer('image/png');
fs.writeFileSync(path.join(rootSampleDir, 'sample_hackathon_certificate.png'), pngBuffer);
fs.writeFileSync(path.join(publicSampleDir, 'sample_hackathon_certificate.png'), pngBuffer);

console.log('sample_hackathon_certificate.png created successfully in sample/ and frontend/public/sample/ !');
