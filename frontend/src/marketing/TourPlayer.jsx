import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Maximize, Pause, Play, RotateCcw } from 'lucide-react';
import { MODULES } from './content';

// Start time (seconds) of each chapter inside public/marketing/tour.mp4.
// If you replace the video, update these numbers.
const CHAPTERS = [
  { id: 'intro', label: 'Intro', start: 0, text: 'What SocialJug does, in a few seconds.' },
  { id: 'dashboard', label: 'Dashboard', start: 3.6, text: 'Your accounts, posts and next steps on one screen.' },
  { id: 'accounts', label: 'Accounts', start: 10.6 },
  { id: 'agent', label: 'AI Agent', start: 16.1 },
  { id: 'posts', label: 'Posts', start: 24.1 },
  { id: 'scheduler', label: 'Scheduler', start: 29.6 },
  { id: 'inbox', label: 'Inbox', start: 36.6 },
  { id: 'analytics', label: 'Analytics', start: 46.1 },
  { id: 'outro', label: 'Get started', start: 52.6, text: 'Create your account and plan your first week.' },
];
const DURATION = 57.2;

const endOf = (i) => (CHAPTERS[i + 1] ? CHAPTERS[i + 1].start : DURATION);
const clock = (s) => `0:${String(Math.floor(s)).padStart(2, '0')}`;
const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Plays by itself (muted) while on screen, pauses when scrolled away
export default function TourPlayer() {
  const boxRef = useRef(null);
  const videoRef = useRef(null);
  const chipsRef = useRef(null);
  const pausedByUser = useRef(false);
  const visible = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [near, setNear] = useState(false);

  const play = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true; // browsers only allow autoplay when muted
    video.play()?.catch(() => {}); // blocked (e.g. low power mode): the play button stays
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !window.IntersectionObserver) { setNear(true); return undefined; }

    // Download the file only when the visitor gets close to it
    const loader = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNear(true); loader.disconnect(); }
    }, { rootMargin: '600px' });

    const player = new IntersectionObserver(([entry]) => {
      visible.current = entry.intersectionRatio >= 0.4;
      if (!visible.current) videoRef.current?.pause();
      else if (!pausedByUser.current && !prefersReducedMotion()) play();
    }, { threshold: [0, 0.4] });

    loader.observe(box);
    player.observe(box);
    return () => { loader.disconnect(); player.disconnect(); };
  }, [play]);

  // Smooth progress bars while playing
  useEffect(() => {
    if (!playing) return undefined;
    let frame;
    const tick = () => {
      if (videoRef.current) setTime(videoRef.current.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  let active = 0;
  CHAPTERS.forEach((c, i) => { if (time >= c.start - 0.05) active = i; });
  const chapter = CHAPTERS[active];
  const mod = MODULES.find((m) => m.id === chapter.id);

  // Keep the current chapter visible in the scrollable row (without moving the page)
  useEffect(() => {
    const row = chipsRef.current;
    const chip = row?.children[active];
    if (chip) row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
  }, [active]);

  const seek = (seconds) => {
    const video = videoRef.current;
    if (!video) return;
    const jump = () => { video.currentTime = seconds; setTime(seconds); };
    pausedByUser.current = false;
    setNear(true);
    if (video.readyState >= 1) jump();
    else video.addEventListener('loadedmetadata', jump, { once: true });
    play();
  };

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    pausedByUser.current = !video.paused;
    if (video.paused) play(); else video.pause();
  };

  const fullscreen = () => {
    const video = videoRef.current;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (video?.requestFullscreen) video.requestFullscreen();
    else video?.webkitEnterFullscreen?.(); // iPhone
  };

  return (
    <div ref={boxRef} className="mk-tour">
      <div className="mk-tour__screen">
        <video
          ref={videoRef}
          src="/marketing/tour.mp4"
          poster="/marketing/tour-poster.webp"
          width="1280"
          height="720"
          preload={near ? 'auto' : 'none'}
          muted
          loop
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onSeeked={(e) => setTime(e.currentTarget.currentTime)}
          onClick={toggle}
          aria-label="SocialJug product tour, captioned, no sound"
        />
        {!playing && (
          <button type="button" onClick={toggle} className="mk-tour__big sh-grad-brand" aria-label="Play video">
            <Play className="ml-1 h-7 w-7 fill-current" />
          </button>
        )}
      </div>

      <div className="mk-tour__bar">
        <button type="button" onClick={toggle} className="mk-tour__ctrl" aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button type="button" onClick={() => seek(0)} className="mk-tour__ctrl" aria-label="Start again">
          <RotateCcw className="h-4 w-4" />
        </button>
        <div ref={chipsRef} className="mk-tour__chapters">
          {CHAPTERS.map((c, i) => (
            <button key={c.id} type="button" onClick={() => seek(c.start + 0.3)} className={`mk-tour__chip${i === active ? ' is-active' : ''}`} aria-current={i === active ? 'step' : undefined}>
              <span>{c.label}</span>
              <i><b style={{ transform: `scaleX(${Math.min(Math.max((time - c.start) / (endOf(i) - c.start), 0), 1)})` }} /></i>
            </button>
          ))}
        </div>
        <span className="mk-tour__time">{clock(time)} / {clock(DURATION)}</span>
        <button type="button" onClick={fullscreen} className="mk-tour__ctrl" aria-label="Full screen">
          <Maximize className="h-4 w-4" />
        </button>
      </div>

      <div className="mk-tour__info">
        <p><strong>{mod ? mod.title : chapter.label}.</strong> {mod ? mod.points[0] : chapter.text}</p>
        {mod
          ? <Link to={`/features#${mod.id}`}>Explore {mod.tag} <ArrowRight className="h-4 w-4" /></Link>
          : <Link to="/register">Get Started <ArrowRight className="h-4 w-4" /></Link>}
      </div>
    </div>
  );
}
