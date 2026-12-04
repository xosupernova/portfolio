// Early theme application to avoid flash of unstyled theme
(function () {
  try {
    var cookieMatch = document.cookie.match(/(?:^|; )theme=([^;]+)/);
    var stored =
      (cookieMatch ? decodeURIComponent(cookieMatch[1]) : null) ||
      localStorage.getItem('theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark =
      stored === 'light' ? false : stored === 'dark' ? true : prefersDark;
    document.documentElement.classList.toggle('dark', isDark);
  } catch {
    // Ignore storage/cookie errors
  }
})();
