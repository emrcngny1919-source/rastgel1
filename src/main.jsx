import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import './style.css';

function App() {
  const localVideo = useRef(null), remoteVideo = useRef(null), pc = useRef(null), streamRef = useRef(null), socketRef = useRef(null);
  const [status, setStatus] = useState('Hazırsın. Kameranı açıp eşleşmeye başlayabilirsin.');
  const [connected, setConnected] = useState(false), [searching, setSearching] = useState(false);
  const [mic, setMic] = useState(true), [camera, setCamera] = useState(true), [facing, setFacing] = useState('user');
  const [gender, setGender] = useState('other'), [preference, setPreference] = useState('all'), [country, setCountry] = useState('all');
  const [premium, setPremium] = useState(false), [showFilters, setShowFilters] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('searching', () => { setSearching(true); setConnected(false); setStatus('Sana uygun biri aranıyor…'); });
    socket.on('matched', async ({ initiator }) => {
      setSearching(false); setConnected(true); setStatus('Eşleşme bulundu! Görüşme başlıyor.');
      try {
        const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        pc.current = peer;
        streamRef.current?.getTracks().forEach(track => peer.addTrack(track, streamRef.current));
        peer.ontrack = event => { if (remoteVideo.current) remoteVideo.current.srcObject = event.streams[0]; };
        peer.onicecandidate = event => { if (event.candidate) socket.emit('signal', { candidate: event.candidate }); };
        peer.onconnectionstatechange = () => {
          if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) setStatus('Bağlantı kesildi. Yeniden eşleşebilirsin.');
        };
        if (initiator) {
          const offer = await peer.createOffer(); await peer.setLocalDescription(offer); socket.emit('signal', { description: peer.localDescription });
        }
      } catch (e) { setError('Görüşme başlatılamadı: ' + e.message); }
    });
    socket.on('signal', async payload => {
      const peer = pc.current;
      if (!peer) return;
      try {
        if (payload.description) {
          await peer.setRemoteDescription(payload.description);
          if (payload.description.type === 'offer') {
            const answer = await peer.createAnswer(); await peer.setLocalDescription(answer); socket.emit('signal', { description: peer.localDescription });
          }
        } else if (payload.candidate) await peer.addIceCandidate(payload.candidate);
      } catch (e) { console.warn('WebRTC signaling:', e); }
    });
    socket.on('partner-left', () => { closePeer(); setConnected(false); setSearching(false); setStatus('Karşı taraf ayrıldı. Yeni biriyle eşleşebilirsin.'); });
    return () => { closePeer(); socket.disconnect(); streamRef.current?.getTracks().forEach(t => t.stop()); };
  }, []);

  function closePeer() {
    if (pc.current) { pc.current.ontrack = null; pc.current.close(); pc.current = null; }
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
  }
  async function startCamera(nextFacing = facing) {
    try {
      streamRef.current?.getTracks().forEach(t => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextFacing }, audio: true });
      streamRef.current = stream;
      if (localVideo.current) localVideo.current.srcObject = stream;
      setError(''); setCamera(true); setMic(true);
      return true;
    } catch (e) {
      setError('Kamera/mikrofon izni gerekli. Tarayıcı izinlerini kontrol et. ' + e.message);
      return false;
    }
  }
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) { setError('Kamera erişimi için HTTPS bağlantısı veya localhost gerekli.'); return; }
    if (!streamRef.current && !(await startCamera())) return;
    closePeer(); setConnected(false); setSearching(true);
    socketRef.current.emit('find-partner', { gender, preference: premium ? preference : 'all', country: premium ? country : 'all' });
  }
  function next() {
    closePeer(); setConnected(false); setSearching(true);
    socketRef.current.emit('find-partner', { gender, preference: premium ? preference : 'all', country: premium ? country : 'all' });
  }
  function toggleMic() {
    const value = !mic; streamRef.current?.getAudioTracks().forEach(t => t.enabled = value); setMic(value);
  }
  function toggleCamera() {
    const value = !camera; streamRef.current?.getVideoTracks().forEach(t => t.enabled = value); setCamera(value);
  }
  async function switchCamera() {
    const nextFacing = facing === 'user' ? 'environment' : 'user';
    const ok = await startCamera(nextFacing);
    if (ok) setFacing(nextFacing);
  }
  function stop() {
    socketRef.current.emit('next'); closePeer(); setConnected(false); setSearching(false);
    streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null;
    if (localVideo.current) localVideo.current.srcObject = null;
    setStatus('Görüşme sonlandırıldı.');
  }
  function report() {
    if (confirm('Bu kullanıcıyı şikâyet etmek istiyor musun?')) {
      socketRef.current.emit('report', { reason: 'user_report' });
      closePeer(); setConnected(false); setSearching(false); setStatus('Şikâyetin alındı. Güvenliğin için eşleşme sonlandırıldı.');
    }
  }
  return <main className="app">
    <header><div className="brand"><span className="brand-icon">◉</span> RASTGEL</div><button className="premium" onClick={() => setPremium(v => !v)}>♛ {premium ? 'Premium açık' : 'Premium'}</button></header>
    <section className="intro"><div className="eyebrow">● CANLI • YENİ İNSANLAR</div><h1>Bir dokunuş,<br/><em>yeni bir tanışma.</em></h1><p>Rastgele eşleş. Göz göze gel. Sohbete başla.</p></section>
    <section className="videos">
      <div className="video-card"><video ref={remoteVideo} autoPlay playsInline className="video" /><div className="video-label">🌐 KARŞINDAKİ KİŞİ</div>{!connected && <div className="placeholder"><span>✦</span><b>{searching ? 'Eşleşme aranıyor…' : 'Henüz eşleşme yok'}</b><small>{searching ? 'Biraz bekle, yeni biri geliyor.' : 'Başlamak için eşleş butonuna dokun.'}</small></div>}</div>
      <div className="video-card local"><video ref={localVideo} autoPlay muted playsInline className="video mirror" /><div className="video-label">SEN</div>{!streamRef.current && <div className="placeholder"><span>◉</span><b>Kamera önizlemesi</b><small>Kameran yalnızca sen başlattığında açılır.</small></div>}</div>
    </section>
    <div className="status"><i className={searching ? 'pulse' : ''}></i>{status}</div>
    {error && <div className="error">{error}</div>}
    <section className="controls">
      <button className="control" onClick={toggleMic} disabled={!streamRef.current}>🎙️<small>{mic ? 'Mikrofon açık' : 'Mikrofon kapalı'}</small></button>
      <button className="control" onClick={toggleCamera} disabled={!streamRef.current}>📹<small>{camera ? 'Kamera açık' : 'Kamera kapalı'}</small></button>
      <button className="main-btn" onClick={searching ? stop : (connected ? next : start)}>{searching ? 'ARAMAYI DURDUR' : connected ? 'SONRAKİ KİŞİ  ›' : '⚡ HEMEN EŞLEŞ'}</button>
      <button className="control" onClick={switchCamera} disabled={!streamRef.current}>🔄<small>Kamera değiştir</small></button>
      <button className="control" onClick={report} disabled={!connected}>🚩<small>Şikâyet</small></button>
    </section>
    <section className="filter-row"><button className="filter-toggle" onClick={() => setShowFilters(v => !v)}>⚙ Eşleşme tercihleri {premium ? '♛' : '·'}</button><span>{premium ? 'Premium filtreleri açık' : 'Rastgele eşleşme ücretsiz'}</span></section>
    {showFilters && <section className="filters"><label>Senin profilin<select value={gender} onChange={e => setGender(e.target.value)}><option value="other">Belirtmek istemiyorum</option><option value="woman">Kadın</option><option value="man">Erkek</option></select></label><label>Kimlerle eşleşmek istiyorsun<select value={preference} disabled={!premium} onChange={e => setPreference(e.target.value)}><option value="all">Herkes</option><option value="woman">Kadınlar</option><option value="man">Erkekler</option></select></label><label>Ülke<select value={country} disabled={!premium} onChange={e => setCountry(e.target.value)}><option value="all">Tüm ülkeler</option><option value="Türkiye">Türkiye</option></select></label>{!premium && <p>Ülke ve cinsiyet filtreleri Premium özelliği olarak tasarlandı. Premium ödeme henüz etkin değil.</p>}</section>}
    <footer><b>RASTGEL</b><span>Yalnızca 18 yaş ve üzeri. Saygılı ol, güvende kal.</span><span>Güvenlik: Rahatsız edici davranışları şikâyet et.</span></footer>
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);