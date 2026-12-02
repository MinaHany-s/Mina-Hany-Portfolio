export const profile = {
  name: 'Mina Hany',
  email: 'minahany0001@gmail.com',
  github: 'https://github.com/MinaHany-s',
  linkedin: 'https://www.linkedin.com/in/mina--hany/',
};

export const projects = [
  {
    id: 'notely',
    name: 'NOTELY',
    stack: ['React', 'Node.js', 'Express.js', 'MongoDB'],
    desktopImage: '/assets/projects/notely-signin-desktop.png',
    mobileImage: '/assets/projects/notely-signin-mobile.png',
    live: 'https://notelyy-drab.vercel.app/',
    api: 'https://notely-five-pied.vercel.app/',
    repositories: [
      { kind: 'frontend', url: 'https://github.com/MinaHany-s/NOTELY-WEBSITE' },
      { kind: 'backend', url: 'https://github.com/MinaHany-s/NOTELY' },
    ],
  },
  {
    id: 'cinemato',
    name: 'CINEMATO',
    stack: ['React', 'TypeScript', 'TMDB API'],
    desktopImage: '/assets/projects/cinemato-home-desktop.webp',
    mobileImage: '/assets/projects/cinemato-home-mobile.webp',
    live: 'https://cinemato-five.vercel.app/',
    repositories: [
      { kind: 'source', url: 'https://github.com/MinaHany-s/Cinemato' },
    ],
  },
  {
    id: 'quiz-app',
    name: 'QUIZ APP',
    stack: ['React', 'TypeScript', 'Open Trivia DB'],
    desktopImage: '/assets/projects/quiz-setup-desktop.png',
    mobileImage: '/assets/projects/quiz-setup-mobile.png',
    live: 'https://quiz-app-phi-one.vercel.app/',
    repositories: [
      { kind: 'source', url: 'https://github.com/MinaHany-s/Quiz-app' },
    ],
  },
];

export const competitivePhotos = [
  { src: '/assets/ECPCpics/main.jpg', width: 1320, height: 890 },
  { src: '/assets/ECPCpics/pic1.jpg', width: 1080, height: 720 },
  { src: '/assets/ECPCpics/pic2.jpg', width: 960, height: 1280 },
  { src: '/assets/ECPCpics/pic3.jpg', width: 1280, height: 960 },
  { src: '/assets/ECPCpics/pic4.jpg', width: 1080, height: 720 },
];

export const stackGroups = [
  {
    id: 'backend',
    items: ['Node.js', 'Express.js', 'REST APIs', 'JWT'],
  },
  {
    id: 'frontend',
    items: ['React', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'React Router', 'Axios'],
  },
  {
    id: 'databases',
    items: ['MongoDB', 'Mongoose'],
  },
  {
    id: 'tools',
    items: ['Git & GitHub', 'Postman', 'Vite', 'VS Code'],
  },
];
