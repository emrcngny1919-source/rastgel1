import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
app.use(cors());
app.use(express.json());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const waiting = [];
const partners = new Map();
const reports = [];
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function removeFromQueue(id) {
  const i = waiting.findIndex(x => x.id === id);
  if (i >= 0) waiting.splice(i, 1);
}
function unpair(socket, notify = true) {
  removeFromQueue(socket.id);
  const partnerId = partners.get(socket.id);
  partners.delete(socket.id);
  if (partnerId) {
    partners.delete(partnerId);
    const peer = io.sockets.sockets.get(partnerId);
    if (peer && notify) peer.emit('partner-left');
  }
}
function compatible(a, b) {
  const genderOk = a.preference === 'all' || b.gender === a.preference;
  const reverseOk = b.preference === 'all' || a.gender === b.preference;
  const countryOk = !a.country || a.country === 'all' || a.country === b.country;
  const reverseCountryOk = !b.country || b.country === 'all' || b.country === a.country;
  return genderOk && reverseOk && countryOk && reverseCountryOk;
}
function findMatch(socket, profile) {
  removeFromQueue(socket.id);
  const index = waiting.findIndex(item => compatible(profile, item.profile));
  if (index < 0) {
    waiting.push({ id: socket.id, profile });
    socket.emit('searching');
    return;
  }
  const candidate = waiting.splice(index, 1)[0];
  partners.set(socket.id, candidate.id);
  partners.set(candidate.id, socket.id);
  socket.emit('matched', { initiator: true });
  io.to(candidate.id).emit('matched', { initiator: false });
}
io.on('connection', socket => {
  socket.on('find-partner', profile => {
    unpair(socket, true);
    const clean = {
      gender: ['woman','man','other'].includes(profile?.gender) ? profile.gender : 'other',
      preference: ['woman','man','all'].includes(profile?.preference) ? profile.preference : 'all',
      country: typeof profile?.country === 'string' ? profile.country.slice(0, 60) : 'all'
    };
    findMatch(socket, clean);
  });
  socket.on('signal', payload => {
    const peer = partners.get(socket.id);
    if (peer) io.to(peer).emit('signal', payload);
  });
  socket.on('next', () => {
    unpair(socket, true);
    socket.emit('partner-left');
  });
  socket.on('report', data => {
    const peer = partners.get(socket.id);
    reports.push({ reporter: socket.id, reported: peer || null, reason: String(data?.reason || 'other').slice(0, 120), at: Date.now() });
    unpair(socket, true);
    socket.emit('partner-left');
  });
  socket.on('disconnect', () => unpair(socket, true));
});
app.get('/health', (_, res) => res.json({ ok: true, app: 'RASTGEL' }));
app.use(express.static(path.join(__dirname, '../dist')));
app.get('*', (_, res) => res.sendFile(path.join(__dirname, '../dist/index.html')));
const port = process.env.PORT || 3001;
server.listen(port, '0.0.0.0', () => console.log(`RASTGEL listening on ${port}`));