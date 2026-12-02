import React from 'react';

export default function TechStackFallback({ skills }) {
  return (
    <div className="tech-orbit-fallback" aria-hidden="true">
      {skills.map((skill, index) => {
        const angle = (Math.PI * 2 * index) / skills.length - Math.PI / 2;
        const iconColor = skill.icon?.hex ? `#${skill.icon.hex}` : '#c4c9d0';

        return (
          <span
            className="tech-orbit-fallback-item"
            key={skill.name}
            style={{
              '--fallback-x': `${50 + Math.cos(angle) * 35}%`,
              '--fallback-y': `${50 + Math.sin(angle) * 35}%`,
              '--fallback-delay': `${index * -0.35}s`,
              '--brand-color': iconColor,
            }}
          >
            {skill.icon ? (
              <svg viewBox="0 0 24 24">
                <path d={skill.icon.path} />
              </svg>
            ) : (
              skill.textIcon
            )}
          </span>
        );
      })}
    </div>
  );
}
