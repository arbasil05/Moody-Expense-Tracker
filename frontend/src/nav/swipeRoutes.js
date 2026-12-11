export const swipeRoutes = {
  '/': { up: '/add', left: '/transactions', right: '/analytics' },
  '/transactions': { right: '/' },
  '/analytics': { left: '/' },
  '/add': { down: '/' },
};
