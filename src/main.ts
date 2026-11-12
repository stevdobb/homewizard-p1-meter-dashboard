import '@fontsource-variable/geist'
import '@fontsource/geist-mono/400.css'
import 'vue-sonner/style.css'
import './assets/main.css'

import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
