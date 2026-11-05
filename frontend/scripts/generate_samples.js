import fs from 'fs';
import path from 'path';
import { jsPDF } from 'jspdf';

const rootSampleDir = path.resolve('..', 'sample');
const publicSampleDir = path.resolve('public', 'sample');

if (!fs.existsSync(rootSampleDir)) {
  fs.mkdirSync(rootSampleDir, { recursive: true });
}
if (!fs.existsSync(publicSampleDir)) {
  fs.mkdirSync(publicSampleDir, { recursive: true });
}

// 1. Generate Sample PDF using jsPDF
const doc = new jsPDF({
  orientation: 'landscape',
  unit: 'mm',
  format: 'a4',
});

// Maroon & Gold border
doc.setDrawColor(139, 26, 58); // Maroon
doc.setLineWidth(2);
doc.rect(10, 10, 277, 190);

doc.setDrawColor(212, 175, 55); // Gold
doc.setLineWidth(0.8);
doc.rect(14, 14, 269, 182);

// Header
doc.setFont('helvetica', 'bold');
doc.setFontSize(18);
doc.setTextColor(139, 26, 58);
doc.text('NATIONAL PROGRAMME ON TECHNOLOGY ENHANCED LEARNING', 148, 30, { align: 'center' });

doc.setFontSize(12);
doc.setTextColor(100, 116, 139);
doc.text('A Project Funded by Ministry of HRD, Government of India', 148, 38, { align: 'center' });

doc.setFontSize(22);
doc.setFont('times', 'bolditalic');
doc.setTextColor(11, 37, 69); // Navy
doc.text('NPTEL Online Certification', 148, 55, { align: 'center' });

doc.setFont('helvetica', 'normal');
doc.setFontSize(12);
doc.setTextColor(71, 85, 105);
doc.text('This is to certify that', 148, 70, { align: 'center' });

// Student Name
doc.setFontSize(24);
doc.setFont('helvetica', 'bold');
doc.setTextColor(139, 26, 58);
doc.text('Karthik Shenoy', 148, 85, { align: 'center' });

doc.setLineWidth(0.5);
doc.line(90, 89, 206, 89);

doc.setFontSize(13);
doc.setFont('helvetica', 'normal');
doc.setTextColor(51, 65, 85);
doc.text('has successfully completed the National Level course', 148, 100, { align: 'center' });

// Course Title
doc.setFontSize(20);
doc.setFont('helvetica', 'bold');
doc.setTextColor(11, 37, 69);
doc.text('Cloud Computing', 148, 115, { align: 'center' });

doc.setFontSize(14);
doc.setFont('helvetica', 'normal');
doc.setTextColor(71, 85, 105);
doc.text('with a consolidated score of 88%', 148, 128, { align: 'center' });

doc.setFontSize(16);
doc.setFont('helvetica', 'bold');
doc.setTextColor(212, 175, 55);
doc.text('Elite Certification', 148, 142, { align: 'center' });

doc.setFontSize(11);
doc.setFont('helvetica', 'normal');
doc.setTextColor(100, 116, 139);
doc.text('Dated: 15 Oct 2024', 148, 155, { align: 'center' });

// Signatures
doc.line(35, 180, 85, 180);
doc.text('Prof. Coordinator', 60, 186, { align: 'center' });
doc.text('IIT Kharagpur', 60, 191, { align: 'center' });

doc.line(210, 180, 260, 180);
doc.text('Prof. Dean Academics', 235, 186, { align: 'center' });
doc.text('NPTEL Center', 235, 191, { align: 'center' });

const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
fs.writeFileSync(path.join(rootSampleDir, 'sample_nptel_certificate.pdf'), pdfBuffer);
fs.writeFileSync(path.join(publicSampleDir, 'sample_nptel_certificate.pdf'), pdfBuffer);

console.log('Sample PDF generated successfully.');

// 2. Generate Sample Image Certificate (PNG)
// We will generate an SVG and also save it, plus a data URL PNG
const svgCertificate = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="630" viewBox="0 0 900 630">
  <rect width="900" height="630" fill="#FCFAF8" />
  <rect x="25" y="25" width="850" height="580" fill="none" stroke="#8B1A3A" stroke-width="8" rx="8" />
  <rect x="40" y="40" width="820" height="550" fill="none" stroke="#D4AF37" stroke-width="2" stroke-dasharray="6,4" />
  
  <text x="450" y="85" font-family="'Times New Roman', serif" font-size="22" font-weight="bold" fill="#8B1A3A" text-anchor="middle" letter-spacing="1">MINISTRY OF EDUCATION &amp; AICTE</text>
  <text x="450" y="115" font-family="Arial, sans-serif" font-size="14" fill="#64748B" text-anchor="middle">Government of India Innovation Cell</text>
  <text x="450" y="145" font-family="Arial, sans-serif" font-size="16" font-weight="bold" fill="#0B2545" text-anchor="middle">SMART INDIA HACKATHON 2024 - NATIONAL LEVEL</text>
  
  <text x="450" y="200" font-family="'Times New Roman', serif" font-size="36" font-style="italic" font-weight="bold" fill="#8B1A3A" text-anchor="middle">Certificate of Achievement</text>
  <text x="450" y="240" font-family="Arial, sans-serif" font-size="14" fill="#64748B" text-anchor="middle">THIS IS TO CERTIFY THAT</text>
  
  <text x="450" y="290" font-family="Georgia, serif" font-size="32" font-weight="bold" fill="#1A181B" text-anchor="middle">Aditi Rao</text>
  <line x1="250" y1="305" x2="650" y2="305" stroke="#C00000" stroke-width="1.5" />
  
  <text x="450" y="350" font-family="Arial, sans-serif" font-size="16" fill="#334155" text-anchor="middle">has secured <tspan font-weight="bold" fill="#8B1A3A">First Place</tspan> in the National Level Hackathon</text>
  <text x="450" y="390" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#0B2545" text-anchor="middle">"Smart India Hackathon 2024"</text>
  <text x="450" y="425" font-family="Arial, sans-serif" font-size="15" fill="#64748B" text-anchor="middle">under the category of Technical Software on 12-09-2024</text>
  
  <circle cx="450" cy="490" r="34" fill="#FEF3C7" stroke="#D4AF37" stroke-width="3" />
  <text x="450" y="492" font-family="Georgia, serif" font-size="10" font-weight="bold" fill="#8B1A3A" text-anchor="middle">OFFICIAL</text>
  <text x="450" y="506" font-family="Georgia, serif" font-size="9" font-weight="bold" fill="#8B1A3A" text-anchor="middle">WINNER</text>
  
  <line x1="140" y1="520" x2="280" y2="520" stroke="#475569" stroke-width="1" />
  <text x="210" y="540" font-family="Arial, sans-serif" font-size="13" font-weight="600" fill="#334155" text-anchor="middle">Chief Coordinator</text>
  <text x="210" y="555" font-family="Arial, sans-serif" font-size="11" fill="#64748B" text-anchor="middle">AICTE New Delhi</text>
  
  <line x1="620" y1="520" x2="760" y2="520" stroke="#475569" stroke-width="1" />
  <text x="690" y="540" font-family="Arial, sans-serif" font-size="13" font-weight="600" fill="#334155" text-anchor="middle">Organizing Chairman</text>
  <text x="690" y="555" font-family="Arial, sans-serif" font-size="11" fill="#64748B" text-anchor="middle">Smart India Hackathon</text>
</svg>`;

// Save SVG sample as well
fs.writeFileSync(path.join(rootSampleDir, 'sample_hackathon_certificate.svg'), svgCertificate);
fs.writeFileSync(path.join(publicSampleDir, 'sample_hackathon_certificate.svg'), svgCertificate);

// Also generate a high-res PNG from SVG using an HTML/Canvas or simple bitmap script
console.log('Sample files created in sample/ and frontend/public/sample/');
