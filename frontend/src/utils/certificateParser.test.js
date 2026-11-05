import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCertificateText,
  checkStudentNameMatch,
  extractDate,
  extractPosition,
  extractLevel,
  extractCategory,
  extractStudentName,
  extractTitle,
} from './certificateParser.js';

describe('Certificate Parser Suite', () => {
  // Sample 1: Hackathon Winner
  test('Sample 1: Hackathon Winner (Smart India Hackathon 2024)', () => {
    const text = `
      MINISTRY OF EDUCATION & AICTE
      SMART INDIA HACKATHON 2024
      NATIONAL LEVEL INNOVATION COMPETITION
      
      Certificate of Achievement
      This is to certify that
      Aditi Rao
      has secured 1st Prize in the National Hackathon "Smart India Hackathon 2024"
      under the category of Technical Software Edition held on 12-09-2024.
      
      Dr. Abhay Jere
      Chief Innovation Officer
    `;

    const result = parseCertificateText(text);

    assert.equal(result.fields.studentName, 'Aditi Rao');
    assert.equal(result.fields.category, 'Technical');
    assert.equal(result.fields.level, 'National');
    assert.equal(result.fields.position, 'First');
    assert.equal(result.fields.date, '2024-09-12');
    assert.ok(result.fields.title.includes('Smart India Hackathon 2024'));
    assert.equal(result.confidence.studentName, 'High');
    assert.equal(result.confidence.position, 'High');
    assert.equal(result.confidence.category, 'High');
    assert.equal(result.confidence.date, 'High');
  });

  // Sample 2: Sports Participation
  test('Sample 2: Sports Participation (VTU Inter-Collegiate Cricket Tournament)', () => {
    const text = `
      VISVESVARAYA TECHNOLOGICAL UNIVERSITY, BELAGAVI
      DEPARTMENT OF PHYSICAL EDUCATION & SPORTS
      
      Certificate of Participation
      Proudly presented to
      Mr. Vikram Nayak
      for active participation in the VTU Inter-Collegiate Cricket Tournament
      at the State Level sports championship held on 25/11/2024.
      
      Director of Physical Education
    `;

    const result = parseCertificateText(text);

    assert.equal(result.fields.studentName, 'Vikram Nayak');
    assert.equal(result.fields.category, 'Sports');
    assert.equal(result.fields.level, 'State');
    assert.equal(result.fields.position, 'Participation');
    assert.equal(result.fields.date, '2024-11-25');
    assert.ok(result.fields.title.toLowerCase().includes('cricket'));
    assert.equal(result.confidence.position, 'High');
    assert.equal(result.confidence.category, 'High');
  });

  // Sample 3: NPTEL Online Certification
  test('Sample 3: NPTEL Certification (Cloud Computing)', () => {
    const text = `
      NPTEL Online Certification
      Funding by Ministry of HRD, Govt. of India
      
      This is to certify that
      Karthik Shenoy
      for successfully completing the course
      Cloud Computing
      with a consolidated score of 88%
      Roll No: NPTEL24CS102S33440012
      Elite + Silver Medal
      Dated: 15 Oct 2024
      
      National Level Examination
    `;

    const result = parseCertificateText(text);

    assert.equal(result.fields.studentName, 'Karthik Shenoy');
    assert.equal(result.fields.category, 'Certification');
    assert.equal(result.fields.level, 'National');
    assert.equal(result.fields.position, 'Elite');
    assert.equal(result.fields.date, '2024-10-15');
    assert.ok(result.fields.title.includes('Cloud Computing'));
    assert.equal(result.confidence.studentName, 'High');
  });

  // Sample 4: Industrial Internship
  test('Sample 4: Internship Completion (TechCorp Solutions)', () => {
    const text = `
      TECHCORP SOLUTIONS PVT LTD
      BANGALORE, KARNATAKA
      
      INTERNSHIP EXPERIENCE CERTIFICATE
      Awarded to
      Ms. Sneha Hegde
      This certifies that she has successfully completed a 2-month industrial training internship
      in "Full Stack Software Development Internship"
      from July 1, 2024 to August 30, 2024.
      Dated: 30-08-2024
    `;

    const result = parseCertificateText(text);

    assert.equal(result.fields.studentName, 'Sneha Hegde');
    assert.equal(result.fields.category, 'Internship');
    assert.equal(result.fields.position, 'Completed');
    assert.equal(result.fields.date, '2024-08-30');
    assert.ok(result.fields.title.includes('Full Stack Software Development Internship'));
  });

  // Sample 5: Paper Presentation (International Conference)
  test('Sample 5: Paper Presentation (IEEE International Conference)', () => {
    const text = `
      IEEE INTERNATIONAL CONFERENCE ON COMPUTING & ROBOTICS (ICCR 2024)
      Certificate of Merit
      Presented to
      Rahul Deshmukh
      for securing Second Prize for the research paper presentation
      "International Conference on AI & Robotics Paper Presentation"
      held on 04/05/2024.
      
      Conference Chair
    `;

    const result = parseCertificateText(text);

    assert.equal(result.fields.studentName, 'Rahul Deshmukh');
    assert.equal(result.fields.category, 'Technical');
    assert.equal(result.fields.level, 'International');
    assert.equal(result.fields.position, 'Second');
    assert.equal(result.fields.date, '2024-05-04');
    assert.ok(result.fields.title.includes('International Conference on AI & Robotics Paper Presentation'));
  });

  // Sample 6: Cultural Competition (Classical Dance)
  test('Sample 6: Cultural Classical Dance (State Level)', () => {
    const text = `
      KARNATAKA YOUTH FESTIVAL 2025
      STATE LEVEL CULTURAL FEST
      
      Certificate of Excellence
      Awarded to
      Ananya Bhat
      for securing First Place in the competition
      "State Level Classical Dance Competition"
      held on 18-01-2025.
      
      Festival Convener
    `;

    const result = parseCertificateText(text);

    assert.equal(result.fields.studentName, 'Ananya Bhat');
    assert.equal(result.fields.category, 'Cultural');
    assert.equal(result.fields.level, 'State');
    assert.equal(result.fields.position, 'First');
    assert.equal(result.fields.date, '2025-01-18');
    assert.ok(result.fields.title.includes('Classical Dance Competition'));
  });

  // Sample 7: Academic Quiz / Olympiad
  test('Sample 7: Academic Mathematics Olympiad', () => {
    const text = `
      ALL INDIA MATHEMATICS ASSOCIATION
      NATIONAL MATHEMATICS QUIZ OLYMPIAD
      
      Certificate of Achievement
      Presented to
      Pooja Kamath
      for winning Third Place in the National Mathematics Quiz Olympiad
      conducted across India on February 22, 2025.
    `;

    const result = parseCertificateText(text);

    assert.equal(result.fields.studentName, 'Pooja Kamath');
    assert.equal(result.fields.category, 'Academic');
    assert.equal(result.fields.level, 'National');
    assert.equal(result.fields.position, 'Third');
    assert.equal(result.fields.date, '2025-02-22');
    assert.ok(result.fields.title.includes('National Mathematics Quiz Olympiad'));
  });

  // Sample 8: Udemy / Coursera Certification
  test('Sample 8: Online Course Certification (Udemy Bootcamp)', () => {
    const text = `
      Udemy Certificate of Completion
      
      This is to certify that
      Rohan Pai
      has successfully completed the 60 total hours online course
      "Full Stack Web Development Bootcamp on Udemy"
      Date: 10-12-2024
      Instructors: Dr. Angela Yu
    `;

    const result = parseCertificateText(text);

    assert.equal(result.fields.studentName, 'Rohan Pai');
    assert.equal(result.fields.category, 'Certification');
    assert.equal(result.fields.position, 'Completed');
    assert.equal(result.fields.date, '2024-12-10');
    assert.ok(result.fields.title.includes('Full Stack Web Development Bootcamp on Udemy'));
  });

  // Name Matching Check
  test('Name match validation logic', () => {
    // Matching name
    const match1 = checkStudentNameMatch('Aditi Rao', 'Aditi Rao');
    assert.equal(match1.isMatch, true);
    assert.equal(match1.warning, false);

    // Matching name with title or extra token
    const match2 = checkStudentNameMatch('Mr. Aditi Rao', 'Aditi Rao');
    assert.equal(match2.isMatch, true);
    assert.equal(match2.warning, false);

    // Mismatched name
    const mismatch = checkStudentNameMatch('Vikram Nayak', 'Aditi Rao');
    assert.equal(mismatch.isMatch, false);
    assert.equal(mismatch.warning, true);
    assert.ok(mismatch.message.includes('The name on this certificate does not seem to match'));
  });
});
