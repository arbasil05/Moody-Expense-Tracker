import { useEffect, useRef } from 'react';
import lottie from 'lottie-web';

export function LoginIllustration() {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const animation = lottie.loadAnimation({
      container,
      renderer: 'svg',
      loop: true,
      autoplay: true,
      path: '/loginAnimation.json',
      rendererSettings: {
        preserveAspectRatio: 'xMidYMid meet',
      },
    });

    return () => {
      animation.destroy();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="login-illustration"
      role="img"
      aria-label="Girl and cat riding a broomstick animation"
    />
  );
}
