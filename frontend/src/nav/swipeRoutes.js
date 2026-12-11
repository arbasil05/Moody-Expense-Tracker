export const swipeRoutes = {
  '/': { up: '/add', left: '/transactions', right: '/analytics' },
  '/transactions': { right: '/', up: '/add' },
  '/analytics': { left: '/', up: '/add' },
  '/add': { down: '/' },
};
