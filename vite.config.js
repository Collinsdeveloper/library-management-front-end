import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/books': 'http://127.0.0.1:5000',
      '/categories': 'http://127.0.0.1:5000',
      '/users': 'http://127.0.0.1:5000',
      '/borrow_records': 'http://127.0.0.1:5000',
      '/create': 'http://127.0.0.1:5000',
      '/edit': 'http://127.0.0.1:5000',
      '/delete': 'http://127.0.0.1:5000',
      '/auth': 'http://127.0.0.1:5000',
      '/register': 'http://127.0.0.1:5000',
    },
  },
})
