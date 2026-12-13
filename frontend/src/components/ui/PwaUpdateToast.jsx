import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import './PwaUpdateToast.css';

export function PwaUpdateToast() {
  const { pathname } = useLocation();
  const [ready, setReady] = useState(false);
  const [applying, setApplying] = useState(false);
  const registration = useRef(null);
  const updateRequested = useRef(false);
  const controllerChanged = useRef(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const workers = navigator.serviceWorker;
    let active = true;
    let installing;
    let currentRegistration;
    let previousController = workers.controller;

    function checkWaiting() {
      if (active && currentRegistration.waiting && workers.controller) setReady(true);
    }

    function watchInstalling() {
      installing?.removeEventListener('statechange', checkWaiting);
      installing = currentRegistration.installing;
      installing?.addEventListener('statechange', checkWaiting);
      checkWaiting();
    }

    function checkForUpdate() {
      if (document.hidden || !currentRegistration) return;
      checkWaiting();
      currentRegistration.update().catch(() => {});
    }

    function onControllerChange() {
      const hadController = Boolean(previousController);
      previousController = workers.controller;
      if (updateRequested.current) window.location.reload();
      else if (hadController && previousController) {
        controllerChanged.current = true;
        setReady(true);
      }
    }

    workers.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', checkForUpdate);
    window.addEventListener('online', checkForUpdate);
    workers.register('/sw.js').then((result) => {
      if (!active) return;
      currentRegistration = result;
      registration.current = result;
      result.addEventListener('updatefound', watchInstalling);
      watchInstalling();
    }).catch(() => {});

    return () => {
      active = false;
      workers.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', checkForUpdate);
      window.removeEventListener('online', checkForUpdate);
      currentRegistration?.removeEventListener('updatefound', watchInstalling);
      installing?.removeEventListener('statechange', checkWaiting);
    };
  }, []);

  function applyUpdate() {
    if (updateRequested.current) return;
    const waiting = registration.current?.waiting;
    if (!waiting) {
      if (controllerChanged.current) window.location.reload();
      return;
    }
    updateRequested.current = true;
    setApplying(true);
    waiting.postMessage({ type: 'SKIP_WAITING' });
  }

  if (!ready || pathname === '/add' || pathname === '/add/recurring-payments') return null;
  return (
    <div className="pwa-update-toast">
      <span role="status">App update available</span>
      <button type="button" onClick={applyUpdate} disabled={applying}>
        {applying ? 'Updating…' : 'Update now'}
      </button>
    </div>
  );
}
