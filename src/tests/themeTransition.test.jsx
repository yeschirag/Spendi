import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AppProvider } from '../context/AppContext';
import { ThemeToggle } from '../components/ui/ThemeToggle';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

describe('Circular theme toggle animation', () => {
  const originalStartViewTransition = document.startViewTransition;
  const originalAnimate = document.documentElement.animate;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    const store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
      clear: () => { store.clear(); },
    });
    document.documentElement.classList.remove('dark', 'theme-transitioning');
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.startViewTransition = originalStartViewTransition;
    document.documentElement.animate = originalAnimate;
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('expands circular view transition from the clicked toggle button center', async () => {
    const animateSpy = vi.fn();
    document.documentElement.animate = animateSpy;
    document.startViewTransition = vi.fn((cb) => {
      cb();
      return {
        ready: Promise.resolve(),
        finished: Promise.resolve(),
      };
    });

    render(
      <AppProvider>
        <ThemeToggle />
      </AppProvider>
    );

    const btn = screen.getByRole('button', { name: 'Switch to light mode' });
    btn.getBoundingClientRect = () => ({
      left: 1080,
      top: 16,
      width: 36,
      height: 36,
      right: 1116,
      bottom: 52,
    });

    fireEvent.click(btn);

    await waitFor(() => {
      expect(document.startViewTransition).toHaveBeenCalledTimes(1);
      expect(animateSpy).toHaveBeenCalledTimes(1);
    });

    const [keyframes, options] = animateSpy.mock.calls[0];
    expect(keyframes.clipPath[0]).toBe('circle(0px at 1098px 34px)');
    expect(keyframes.clipPath[1]).toMatch(/^circle\(\d+(\.\d+)?px at 1098px 34px\)$/);
    expect(options).toEqual(
      expect.objectContaining({
        pseudoElement: '::view-transition-new(root)',
      })
    );
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.classList.contains('theme-transitioning')).toBe(false);
  });

  it('skips circular transition and flips theme immediately when reduced motion is enabled', () => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const startSpy = vi.fn();
    document.startViewTransition = startSpy;

    render(
      <AppProvider>
        <ThemeToggle />
      </AppProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(startSpy).not.toHaveBeenCalled();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
