const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { app } = require('../src/server');

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('health endpoint, static frontend, and seeded catalog load', async () => {
  const indexRes = await fetch(`${baseUrl}/`);
  assert.equal(indexRes.status, 200);
  const indexHtml = await indexRes.text();
  assert.ok(indexHtml.includes('College Material Study Hub'));

  const cssRes = await fetch(`${baseUrl}/css/styles.css`);
  assert.equal(cssRes.status, 200);

  const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
  assert.equal(health.status, 'ok');

  const depts = await fetch(`${baseUrl}/api/departments`).then((r) => r.json());
  assert.ok(depts.departments.length >= 6);

  const subs = await fetch(`${baseUrl}/api/subjects?department=CSE&semester=5`).then((r) => r.json());
  assert.ok(subs.subjects.length >= 4);
});

test('student login, bookmark toggle, PDF preview and download', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'manas@bist.edu.in',
      password: 'student123',
      expected_role: 'student'
    })
  });
  assert.equal(loginRes.status, 200);
  const { token, user } = await loginRes.json();
  assert.equal(user.role, 'student');
  assert.ok(token);

  const matsRes = await fetch(`${baseUrl}/api/materials?department=CSE&semester=5&q=DBMS`, {
    headers: { Authorization: `Bearer ${token}` }
  }).then((r) => r.json());
  assert.ok(matsRes.materials.length >= 1);
  const first = matsRes.materials[0];

  // Preview PDF returns valid PDF header
  const previewRes = await fetch(`${baseUrl}/api/materials/${first.id}/preview`);
  assert.equal(previewRes.status, 200);
  assert.match(previewRes.headers.get('content-type'), /application\/pdf/);
  const pdfText = await previewRes.text();
  assert.ok(pdfText.startsWith('%PDF-1.4'));

  // Download increments count
  const dlRes = await fetch(`${baseUrl}/api/materials/${first.id}/download`);
  assert.equal(dlRes.status, 200);
  await dlRes.arrayBuffer();

  const afterDl = await fetch(`${baseUrl}/api/materials/${first.id}`).then((r) => r.json());
  assert.equal(afterDl.material.downloads, first.downloads + 1);

  // Bookmark toggle
  const bm1 = await fetch(`${baseUrl}/api/materials/${first.id}/bookmark`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  }).then((r) => r.json());
  const bm2 = await fetch(`${baseUrl}/api/materials/${first.id}/bookmark`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  }).then((r) => r.json());
  assert.notEqual(bm1.bookmarked, bm2.bookmarked);
});

test('admin upload, update, and delete study material', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@bist.edu.in',
      password: 'admin123',
      expected_role: 'admin'
    })
  });
  assert.equal(loginRes.status, 200);
  const { token } = await loginRes.json();

  const subs = await fetch(`${baseUrl}/api/subjects?department=CSE&semester=5`).then((r) => r.json());
  const subjectId = subs.subjects[0].id;

  const form = new FormData();
  form.append('title', 'Smoke Test Unit 5 Notes');
  form.append('description', 'Temporary uploaded file for automated test verification.');
  form.append('department_code', 'CSE');
  form.append('semester', '5');
  form.append('subject_id', String(subjectId));
  form.append('material_type', 'Notes');
  form.append('unit', 'Unit 5');
  form.append('file', new Blob(['%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n'], { type: 'application/pdf' }), 'smoke-test.pdf');

  const uploadRes = await fetch(`${baseUrl}/api/materials`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form
  });
  assert.equal(uploadRes.status, 201);
  const created = (await uploadRes.json()).material;
  assert.equal(created.title, 'Smoke Test Unit 5 Notes');

  const editRes = await fetch(`${baseUrl}/api/materials/${created.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ title: 'Smoke Test Unit 5 Updated', material_type: 'Important Questions' })
  });
  assert.equal(editRes.status, 200);
  const updated = (await editRes.json()).material;
  assert.equal(updated.title, 'Smoke Test Unit 5 Updated');
  assert.equal(updated.material_type, 'Important Questions');

  const delRes = await fetch(`${baseUrl}/api/materials/${created.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(delRes.status, 200);
});
