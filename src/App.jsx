import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Github,
  Linkedin,
  Mail,
  Menu,
  X,
} from 'lucide-react';
import { competitivePhotos, profile, projects } from './data/content.js';
import { translations } from './data/translations.js';
import usePrefersReducedMotion from './hooks/usePrefersReducedMotion.js';
import HeroPortrait from './components/HeroPortrait.jsx';
import PixelRevealImage from './components/PixelRevealImage.jsx';
import ProjectsGallery from './components/ProjectsGallery.jsx';
import TechStack from './components/TechStack.jsx';
import AskMinaAssistant from './components/AskMinaAssistant.jsx';

const ContactForm = lazy(() => import('./components/ContactForm.jsx'));

function useRevealObserver() {
  useEffect(() => {
    const elements = [...document.querySelectorAll('[data-reveal]')];
    if (!elements.length) return undefined;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('is-revealed'));
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 });

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
}

function LanguageSwitcher({ language, setLanguage, label }) {
  return <div className="language-switch" role="group" aria-label={label} dir="ltr">
    {['en', 'ar'].map((value) => <button
      type="button"
      key={value}
      lang={value}
      aria-pressed={language === value}
      className={language === value ? 'is-selected' : ''}
      onClick={() => setLanguage(value)}
    >{value.toUpperCase()}</button>)}
  </div>;
}

function Navigation({ language, setLanguage, copy, name }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('home');

  useEffect(() => {
    const sections = [...document.querySelectorAll('main section[id]')];
    const navEl = document.querySelector('.site-nav');
    if (!sections.length) return undefined;

    const update = () => {
      const navBottom = navEl ? navEl.getBoundingClientRect().bottom : 72;
      const atBottom = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2;
      let current = sections[0];
      if (atBottom) {
        current = sections[sections.length - 1];
      } else {
        for (let i = 0; i < sections.length; i += 1) {
          if (sections[i].getBoundingClientRect().top <= navBottom + 48) {
            current = sections[i];
          }
        }
      }
      if (current) setActive((previous) => (previous === current.id ? previous : current.id));
    };

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [language]);

  return <header className="site-nav">
    <a href="#home" className="wordmark" aria-label={`${name}, ${copy.nav[0][1]}`} onClick={() => setOpen(false)}>
      <img src="/assets/mina-hany-mark.svg" alt="" width="34" height="34" decoding="async" />
      <span className="wordmark-label">MINA HANY</span>
    </a>
    <nav id="primary-navigation" aria-label={copy.controls.navigation} className={open ? 'nav-list nav-list-open' : 'nav-list'}>
      {copy.nav.map(([id, label]) => <a
        className={active === id ? 'is-active' : ''}
        aria-current={active === id ? 'location' : undefined}
        href={`#${id}`}
        key={id}
        onClick={() => { setOpen(false); setActive(id); }}
      >{label}</a>)}
    </nav>
    <LanguageSwitcher language={language} setLanguage={(value) => { setLanguage(value); setOpen(false); }} label={copy.language} />
    <button className="nav-toggle" type="button" onClick={() => setOpen(!open)} aria-label={open ? copy.controls.closeMenu : copy.controls.openMenu} aria-expanded={open} aria-controls="primary-navigation">
      {open ? <X /> : <Menu />}
    </button>
  </header>;
}

const Hero = React.memo(function Hero({ copy, profile }) {
  return <section id="home" className="hero">
    <div className="hero-grid">
      <div className="hero-copy">
        <h1>{copy.hero.title}</h1>
        <p className="hero-role">{copy.hero.role}</p>
        <p className="hero-lede">{copy.hero.intro}</p>
        <div className="hero-links">
          <a href="#projects" className="link-primary">{copy.hero.work}<ArrowUpRight size={16} aria-hidden="true" /></a>
          <a href="#contact" className="link-secondary">{copy.hero.contact}<ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>
        <div className="hero-socials">
          <a href={profile.github} target="_blank" rel="noreferrer"><Github size={16} aria-hidden="true" />GitHub</a>
          <a href={profile.linkedin} target="_blank" rel="noreferrer"><Linkedin size={16} aria-hidden="true" />LinkedIn</a>
        </div>
      </div>
      <div className="hero-art">
        <div className="hero-portrait-glow" aria-hidden="true" />
        <HeroPortrait alt={copy.hero.portraitAlt} />
      </div>
    </div>
  </section>;
});

const About = React.memo(function About({ copy }) {
  const sectionRef = useRef(null);
  const layersRef = useRef(null);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => {
    const section = sectionRef.current;
    const layers = layersRef.current;
    if (!section || !layers) return undefined;

    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let currentX = 0;
    let currentY = 0;
    let hasPosition = false;
    let boundsLeft = 0;
    let boundsTop = 0;

    const refreshBounds = () => {
      const bounds = layers.getBoundingClientRect();
      boundsLeft = bounds.left;
      boundsTop = bounds.top;
    };
    const setPosition = (x, y) => {
      layers.style.setProperty('--spotlight-x', `${x - boundsLeft}px`);
      layers.style.setProperty('--spotlight-y', `${y - boundsTop}px`);
    };
    const animate = () => {
      const easing = reduceMotion ? 1 : 0.18;
      currentX += (pointerX - currentX) * easing;
      currentY += (pointerY - currentY) * easing;
      setPosition(currentX, currentY);

      if (Math.abs(pointerX - currentX) > 0.2 || Math.abs(pointerY - currentY) > 0.2) {
        frame = requestAnimationFrame(animate);
      } else {
        currentX = pointerX;
        currentY = pointerY;
        setPosition(currentX, currentY);
        frame = 0;
      }
    };
    const onPointerMove = (event) => {
      if (event.pointerType === 'mouse' && reduceMotion) return;
      refreshBounds();
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!hasPosition) {
        currentX = pointerX;
        currentY = pointerY;
        setPosition(currentX, currentY);
        hasPosition = true;
      }
      if (!frame) frame = requestAnimationFrame(animate);
    };
    const onPointerEnter = (event) => {
      refreshBounds();
      section.classList.add('spotlight-active');
      onPointerMove(event);
    };
    const onPointerLeave = (event) => {
      if (event.pointerType === 'touch') return;
      section.classList.remove('spotlight-active');
    };
    const onPointerDown = (event) => {
      if (event.pointerType === 'touch') {
        refreshBounds();
        section.classList.add('spotlight-active');
        onPointerMove(event);
      }
    };
    const onPointerUp = (event) => {
      if (event.pointerType === 'touch') section.classList.remove('spotlight-active');
    };

    section.addEventListener('pointerenter', onPointerEnter);
    section.addEventListener('pointermove', onPointerMove, { passive: true });
    section.addEventListener('pointerleave', onPointerLeave);
    section.addEventListener('pointerdown', onPointerDown, { passive: true });
    section.addEventListener('pointerup', onPointerUp);
    return () => {
      cancelAnimationFrame(frame);
      section.removeEventListener('pointerenter', onPointerEnter);
      section.removeEventListener('pointermove', onPointerMove);
      section.removeEventListener('pointerleave', onPointerLeave);
      section.removeEventListener('pointerdown', onPointerDown);
      section.removeEventListener('pointerup', onPointerUp);
    };
  }, [reduceMotion]);

  return <section id="about" className="about-section wrap" ref={sectionRef}>
    <header className="simple-section-heading" data-reveal><h2>{copy.about.title}</h2></header>
    <div className="about-copy-layers" ref={layersRef} data-reveal>
      <span className="about-spotlight" aria-hidden="true" />
      <p className="about-copy">{copy.about.paragraph}</p>
      <p className="about-copy about-copy-reveal" aria-hidden="true">{copy.about.paragraph}</p>
    </div>
  </section>;
});

const Stack = React.memo(function Stack({ copy }) {
  return <TechStack copy={copy.stack} />;
});

function Projects({ copy }) {
  const [selectedProject, setSelectedProject] = useState(null);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const returnFocusRef = useRef(null);
  const reduceMotion = usePrefersReducedMotion();

  const galleryProjects = useMemo(
    () => projects.map((project) => ({
      ...project,
      image: project.desktopImage,
      summary: copy.projects.summaries[project.id],
    })),
    [copy.projects.summaries],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedProject && !dialog.open) dialog.showModal();
    else if (!selectedProject && dialog.open) dialog.close();
  }, [selectedProject]);

  useEffect(() => {
    if (!selectedProject) {
      returnFocusRef.current?.focus();
      return undefined;
    }
    closeButtonRef.current?.focus();
    return undefined;
  }, [selectedProject]);

  const closeDetails = useCallback(() => dialogRef.current?.close(), []);
  const openDetails = useCallback((project, trigger) => {
    returnFocusRef.current = trigger;
    setSelectedProject(project);
  }, []);

  return <section id="projects" className="projects-section wrap">
    <header className="simple-section-heading" data-reveal><h2>{copy.projects.title}</h2></header>
    <ProjectsGallery
      projects={galleryProjects}
      copy={copy.projects}
      onOpen={openDetails}
      reduceMotion={reduceMotion}
    />
    <dialog
      className="project-detail-dialog"
      ref={dialogRef}
      aria-labelledby="project-detail-title"
      onClose={() => {
        setSelectedProject(null);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDetails();
      }}
    >
      {selectedProject && <div
        className="project-detail-content"
        key={selectedProject.id}
      >
        <div className="project-detail-header">
          <span className="mono">{copy.projects.detailsLabel}</span>
          <button type="button" className="project-detail-close" ref={closeButtonRef} onClick={closeDetails} aria-label={copy.projects.closeDetails}><X size={20} /></button>
        </div>
        <div className="project-detail-visuals">
          <figure>
            <img src={selectedProject.desktopImage} alt={`${selectedProject.name} ${copy.projects.screenshotAlt}`} decoding="async" />
            <figcaption>{copy.projects.desktopPreview}</figcaption>
          </figure>
          <figure className="project-detail-mobile-visual">
            <img src={selectedProject.mobileImage} alt={`${selectedProject.name} ${copy.projects.screenshotAlt} — ${copy.projects.mobilePreview}`} decoding="async" />
            <figcaption>{copy.projects.mobilePreview}</figcaption>
          </figure>
        </div>
        <div className="project-detail-copy">
          <h2 id="project-detail-title" dir="ltr">{selectedProject.name}</h2>
          <h3>{copy.projects.overviewLabel}</h3>
          <p>{copy.projects.summaries[selectedProject.id]}</p>
          <h3>{copy.projects.featuresLabel}</h3>
          <ul className="project-detail-features">
            {copy.projects.features[selectedProject.id].map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
          <h3>{copy.projects.technologies}</h3>
          <ul className="project-tech" aria-label={copy.projects.technologies}>
            {selectedProject.stack.map((item) => <li key={item} dir="ltr">{item}</li>)}
          </ul>
          <div className="project-detail-links">
            <a href={selectedProject.live} target="_blank" rel="noreferrer">{copy.projects.live}<ArrowUpRight size={16} aria-hidden="true" /></a>
            {selectedProject.api && <a href={selectedProject.api} target="_blank" rel="noreferrer">{copy.projects.api}<ArrowUpRight size={16} aria-hidden="true" /></a>}
            {selectedProject.repositories.map((repository) => <a href={repository.url} target="_blank" rel="noreferrer" key={repository.kind}>
              {copy.projects[repository.kind] || copy.projects.source}<ArrowUpRight size={16} aria-hidden="true" />
            </a>)}
          </div>
        </div>
      </div>}
    </dialog>
  </section>;
}

const CompetitiveJourney = React.memo(function CompetitiveJourney({ copy, rtl }) {
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const dialogRef = useRef(null);
  const returnFocusRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedPhoto !== null && !dialog.open) dialog.showModal();
    else if (selectedPhoto === null && dialog.open) dialog.close();
  }, [selectedPhoto]);

  useEffect(() => {
    if (selectedPhoto === null) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? (rtl ? -1 : 1) : (rtl ? 1 : -1);
      setSelectedPhoto((current) => (current + step + competitivePhotos.length) % competitivePhotos.length);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPhoto, rtl]);

  const closeViewer = () => dialogRef.current?.close();
  const movePhoto = (step) => setSelectedPhoto((current) => (current + step + competitivePhotos.length) % competitivePhotos.length);

  return <section id="competitive-programming" className="competitive-section">
    <div className="wrap competitive-inner">
      <div className="competitive-intro">
        <header className="competitive-heading" data-reveal><h2 id="competitive-programming-title">{copy.competitive.title}</h2></header>
        <p className="competitive-story" data-reveal>{copy.competitive.description}</p>
      </div>
      <div className="competitive-gallery" role="group" aria-label={copy.competitive.galleryLabel}>
        {competitivePhotos.map((photo, index) => <figure className={`competitive-photo competitive-photo-${index + 1}`} key={photo.src} data-reveal>
          <PixelRevealImage
            photo={photo}
            alt={copy.competitive.photoAlts[index]}
            label={copy.competitive.photoLabels[index]}
            openLabel={copy.competitive.openPhoto}
            toggleLabel={copy.competitive.togglePixelation}
            onOpen={(event) => {
              returnFocusRef.current = event.currentTarget;
              setSelectedPhoto(index);
            }}
          />
          <figcaption><span>{copy.competitive.photoLabels[index]}</span></figcaption>
        </figure>)}
      </div>
    </div>
    <dialog
      className="competitive-lightbox"
      ref={dialogRef}
      aria-labelledby="competitive-lightbox-title"
      onClose={() => {
        setSelectedPhoto(null);
        returnFocusRef.current?.focus();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeViewer();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeViewer();
        }
      }}
    >
      {selectedPhoto !== null && <div className="competitive-lightbox-content">
        <div className="competitive-lightbox-top">
          <span id="competitive-lightbox-title" className="mono">{copy.competitive.dialogTitle}</span>
          <button type="button" className="competitive-lightbox-close" onClick={closeViewer} aria-label={copy.competitive.closeViewer}><X size={20} /></button>
        </div>
        <figure>
          <img
            src={competitivePhotos[selectedPhoto].src}
            width={competitivePhotos[selectedPhoto].width}
            height={competitivePhotos[selectedPhoto].height}
            decoding="async"
            alt={copy.competitive.photoAlts[selectedPhoto]}
          />
          <figcaption>{copy.competitive.photoLabels[selectedPhoto]}</figcaption>
        </figure>
        <nav className="competitive-lightbox-controls" aria-label={copy.competitive.galleryControls}>
          <button type="button" onClick={() => movePhoto(-1)} aria-label={copy.competitive.previousPhoto}><ArrowLeft size={17} />{copy.competitive.previousPhoto}</button>
          <span className="photo-position"><b dir="ltr">{String(selectedPhoto + 1).padStart(2, '0')} / {String(competitivePhotos.length).padStart(2, '0')}</b></span>
          <button type="button" onClick={() => movePhoto(1)} aria-label={copy.competitive.nextPhoto}>{copy.competitive.nextPhoto}<ArrowRight size={17} /></button>
        </nav>
      </div>}
    </dialog>
  </section>;
});

function ContactFormFallback({ copy }) {
  return <form className="contact-form" aria-label={copy.contact.formLabel} onSubmit={(e) => e.preventDefault()}>
    <label htmlFor="contact-name-placeholder">{copy.contact.name}
      <input id="contact-name-placeholder" name="name" type="text" readOnly />
    </label>
    <label htmlFor="contact-email-placeholder">{copy.contact.email}
      <input id="contact-email-placeholder" name="email" type="email" readOnly />
    </label>
    <label className="contact-field-wide" htmlFor="contact-subject-placeholder">{copy.contact.subject}
      <input id="contact-subject-placeholder" name="subject" type="text" readOnly />
    </label>
    <label className="contact-field-wide" htmlFor="contact-message-placeholder">{copy.contact.message}
      <textarea id="contact-message-placeholder" name="message" rows="5" readOnly />
    </label>
    <button className="contact-submit contact-field-wide" type="button" disabled>
      {copy.contact.submit}<ArrowUpRight size={16} aria-hidden="true" />
    </button>
  </form>;
}

const Contact = React.memo(function Contact({ copy, profile }) {
  const sectionRef = useRef(null);
  const [loadForm, setLoadForm] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || loadForm) return undefined;
    if (!('IntersectionObserver' in window)) {
      setLoadForm(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setLoadForm(true);
      observer.disconnect();
    }, { rootMargin: '400px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadForm]);

  return <section id="contact" className="contact-section" ref={sectionRef}>
    <div className="wrap contact-inner minimal-contact">
      <div className="contact-main">
        <h2 data-reveal>{copy.contact.title}</h2>
        <div className="contact-side" data-reveal>
          <p>{copy.contact.intro}</p>
          <a href={`mailto:${profile.email}`} className="email-link" dir="ltr">
            <Mail size={18} aria-hidden="true" />{profile.email}<ArrowUpRight size={19} aria-hidden="true" />
          </a>
          <div className="social-links">
            <a href={profile.linkedin} target="_blank" rel="noreferrer"><Linkedin size={17} aria-hidden="true" />{copy.contact.linkedin}</a>
            <a href={profile.github} target="_blank" rel="noreferrer"><Github size={17} aria-hidden="true" />{copy.contact.github}</a>
          </div>
        </div>
      </div>
      <div className="contact-form-wrap" data-reveal>
        {loadForm
          ? <Suspense fallback={<ContactFormFallback copy={copy} />}><ContactForm copy={copy} /></Suspense>
          : <ContactFormFallback copy={copy} />}
      </div>
    </div>
  </section>;
});

const Footer = React.memo(function Footer({ copy, profile }) {
  return <footer className="footer wrap">
    <a href="#home" className="footer-mark"><img src="/assets/mina-hany-mark.svg" alt="" width="26" height="26" decoding="async" />{profile.name}</a>
    <span className="mono">© 2026 {profile.name}</span>
    <a href="#home" className="mono">{copy.footer.backTop}<ArrowUpRight size={13} aria-hidden="true" /></a>
  </footer>;
});

export default function App() {
  const [language, setLanguage] = useState(() => {
    try { return window.localStorage.getItem('portfolio-language') === 'ar' ? 'ar' : 'en'; }
    catch { return 'en'; }
  });
  const copy = translations[language];
  const rtl = language === 'ar';
  useRevealObserver();

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    document.title = copy.meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', copy.meta.description);
    document.querySelector('meta[property="og:site_name"]')?.setAttribute('content', copy.meta.title);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', copy.meta.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', copy.meta.description);
    document.querySelector('meta[property="og:locale"]')?.setAttribute('content', rtl ? 'ar_EG' : 'en_US');
    document.querySelector('meta[property="og:image:alt"]')?.setAttribute('content', copy.meta.imageAlt);
    if (rtl && !document.getElementById('ar-font-stylesheet')) {
      const link = document.createElement('link');
      link.id = 'ar-font-stylesheet';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap';
      document.head.appendChild(link);
    }
    try { window.localStorage.setItem('portfolio-language', language); }
    catch { /* The selected language remains active for this visit. */ }
  }, [language, rtl, copy]);

  return <>
    <Navigation language={language} setLanguage={setLanguage} copy={copy} name={profile.name} />
    <main>
      <Hero copy={copy} profile={profile} />
      <About copy={copy} />
      <Stack copy={copy} />
      <Projects copy={copy} />
      <CompetitiveJourney copy={copy} rtl={rtl} />
      <Contact copy={copy} profile={profile} />
    </main>
    <Footer copy={copy} profile={profile} />
    <AskMinaAssistant copy={copy.assistant} language={language} />
  </>;
}
