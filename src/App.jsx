import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Github,
  Linkedin,
  LoaderCircle,
  Mail,
  Menu,
  X,
} from 'lucide-react';
import { ValidationError, useForm } from '@formspree/react';
import { competitivePhotos, profile, projects } from './data/content.js';
import { translations } from './data/translations.js';
import HeroPortrait from './components/HeroPortrait.jsx';
import PixelRevealImage from './components/PixelRevealImage.jsx';
import ProjectsGallery from './components/ProjectsGallery.jsx';
import TechStack from './components/TechStack.jsx';
import AskMinaAssistant from './components/AskMinaAssistant.jsx';

function useMotion() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let context;
    let cancelled = false;
    import('gsap').then(({ gsap }) => import('gsap/ScrollTrigger').then(({ ScrollTrigger }) => {
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      context = gsap.context(() => {
        gsap.utils.toArray('[data-reveal]').forEach((element) => gsap.fromTo(element,
          { y: 18, autoAlpha: 0.6 },
          { y: 0, autoAlpha: 1, duration: 0.65, ease: 'power2.out', scrollTrigger: { trigger: element, start: 'top 90%', once: true } },
        ));
      });
    }));
    return () => {
      cancelled = true;
      context?.revert();
    };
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
    const update = () => {
      const sections = [...document.querySelectorAll('main section[id]')];
      const navBottom = document.querySelector('.site-nav')?.getBoundingClientRect().bottom || 72;
      const atBottom = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2;
      const current = (atBottom ? sections.at(-1) : sections.filter((section) => section.getBoundingClientRect().top <= navBottom + 48).at(-1)) || sections[0];
      if (current) setActive((previous) => previous === current.id ? previous : current.id);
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
    window.addEventListener('resize', onScroll);
    update();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [language]);

  return <header className="site-nav">
    <a href="#home" className="wordmark" aria-label={`${name}, ${copy.nav[0][1]}`} onClick={() => setOpen(false)}>
      <img src="/assets/mina-hany-mark.svg" alt="" />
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

function Hero({ copy, profile }) {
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
}

function About({ copy }) {
  const sectionRef = useRef(null);
  const layersRef = useRef(null);
  const reduceMotion = useReducedMotion();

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
    const setPosition = (x, y) => {
      const bounds = layers.getBoundingClientRect();
      const localX = x - bounds.left;
      const localY = y - bounds.top;
      layers.style.setProperty('--spotlight-x', `${localX}px`);
      layers.style.setProperty('--spotlight-y', `${localY}px`);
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
      section.classList.add('spotlight-active');
      onPointerMove(event);
    };
    const onPointerLeave = (event) => {
      if (event.pointerType === 'touch') return;
      section.classList.remove('spotlight-active');
    };
    const onPointerDown = (event) => {
      if (event.pointerType === 'touch') {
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
}

function Stack({ copy }) {
  return <TechStack copy={copy.stack} />;
}

function Projects({ copy }) {
  const [selectedProject, setSelectedProject] = useState(null);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const returnFocusRef = useRef(null);
  const reduceMotion = useReducedMotion();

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

  const closeDetails = () => dialogRef.current?.close();
  const openDetails = (project, trigger) => {
    returnFocusRef.current = trigger;
    setSelectedProject(project);
  };

  return <section id="projects" className="projects-section wrap">
    <header className="simple-section-heading" data-reveal><h2>{copy.projects.title}</h2></header>
    <ProjectsGallery
      projects={projects.map((project) => ({
        ...project,
        image: project.desktopImage,
        summary: copy.projects.summaries[project.id],
      }))}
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
      <AnimatePresence mode="wait" initial={false}>
        {selectedProject && <motion.div
          className="project-detail-content"
          key={selectedProject.id}
          initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.99 }}
          transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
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
        </motion.div>}
      </AnimatePresence>
    </dialog>
  </section>;
}

function CompetitiveJourney({ copy, rtl }) {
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
}

function ContactForm({ copy }) {
  const [state, handleSubmit] = useForm('xnpdwowv');

  return <form className="contact-form" onSubmit={handleSubmit} aria-busy={state.submitting} aria-label={copy.contact.formLabel}>
    <label htmlFor="contact-name">{copy.contact.name}
      <input id="contact-name" name="name" type="text" autoComplete="name" required minLength={2} />
      <ValidationError className="contact-field-error" field="name" errors={state.errors} />
    </label>
    <label htmlFor="contact-email">{copy.contact.email}
      <input id="contact-email" name="email" type="email" autoComplete="email" required />
      <ValidationError className="contact-field-error" field="email" errors={state.errors} />
    </label>
    <label className="contact-field-wide" htmlFor="contact-subject">{copy.contact.subject}
      <input id="contact-subject" name="subject" type="text" required minLength={2} />
      <ValidationError className="contact-field-error" field="subject" errors={state.errors} />
    </label>
    <label className="contact-field-wide" htmlFor="contact-message">{copy.contact.message}
      <textarea id="contact-message" name="message" rows="5" required minLength={8} />
      <ValidationError className="contact-field-error" field="message" errors={state.errors} />
    </label>
    <button className="contact-submit contact-field-wide" type="submit" disabled={state.submitting}>
      {state.submitting
        ? <><LoaderCircle className="contact-spinner" size={16} aria-hidden="true" />{copy.contact.sending}</>
        : <>{copy.contact.submit}<ArrowUpRight size={16} aria-hidden="true" /></>}
    </button>
    {state.succeeded && <p className="contact-status contact-status-success contact-field-wide" role="status" aria-live="polite">{copy.contact.success}</p>}
    {state.errors && !state.succeeded && <p className="contact-status contact-status-error contact-field-wide" role="alert">{copy.contact.error}</p>}
  </form>;
}

function Contact({ copy, profile }) {
  return <section id="contact" className="contact-section">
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
        <ContactForm copy={copy} />
      </div>
    </div>
  </section>;
}

function Footer({ copy, profile }) {
  return <footer className="footer wrap">
    <a href="#home" className="footer-mark"><img src="/assets/mina-hany-mark.svg" alt="" />{profile.name}</a>
    <span className="mono">© 2026 {profile.name}</span>
    <a href="#home" className="mono">{copy.footer.backTop}<ArrowUpRight size={13} aria-hidden="true" /></a>
  </footer>;
}

export default function App() {
  const [language, setLanguage] = useState(() => {
    try { return window.localStorage.getItem('portfolio-language') === 'ar' ? 'ar' : 'en'; }
    catch { return 'en'; }
  });
  const copy = translations[language];
  const rtl = language === 'ar';
  useMotion();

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
