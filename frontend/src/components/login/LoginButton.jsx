export function LoginButton({ isLoading = false, disabled = false }) {
  return (
    <button
      type="submit"
      className="login-button"
      disabled={disabled || isLoading}
      aria-busy={isLoading}
    >
      {isLoading ? 'Logging in...' : 'Log In'}
    </button>
  );
}
