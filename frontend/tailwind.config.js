export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: '#F4F5F2',
        surface: '#FFFFFF',
        borderline: '#D9DDD7',
        ink: '#141918',
        inkMuted: '#4A5452',
        brand: '#0F5C45',
        brandHover: '#0B4634',
        brandSoft: '#E8F3EE',
      },
    },
  },
  plugins: [],
}
