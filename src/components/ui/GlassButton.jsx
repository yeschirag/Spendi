import React from 'react';
import clsx from 'clsx';

/**
 * Apple-style liquid glass button.
 * Does NOT override background color — set that via className (e.g. bg-black text-white).
 * Only adds: backdrop-blur, inset highlight, border rim, and smooth press animation.
 */
export const GlassButton = ({ children, onClick, className = '', style = {}, type = 'button', disabled = false }) => (
  <button
    type={type}
    onClick={onClick}
    disabled={disabled}
    className={clsx('app-button', className)}
    style={{
      fontFamily: "var(--font-body)",
      transition: 'transform 0.15s ease, opacity 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, background-color 0.15s ease',
      ...style,
    }}
  >
    {children}
  </button>
);

export default GlassButton;
