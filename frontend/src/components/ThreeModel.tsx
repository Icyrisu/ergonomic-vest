import { useEffect, useRef } from 'react';
import { initThreeModel } from '../utils/three-setup';

export default function ThreeModel() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      const cleanup = initThreeModel(containerRef.current);
      return () => {
        if (cleanup) cleanup();
      };
    }
  }, []);

  return (
    <div
      ref={containerRef}
      id="three-container"
      className="w-full h-full min-h-[300px] bg-[#FAFBF9] relative overflow-hidden"
    />
  );
}
