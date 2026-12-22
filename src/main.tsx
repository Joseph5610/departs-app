import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from 'next-themes'
import App from './App'
import { ErrorBoundary } from './components/Modals/ErrorBoundary'
import { TooltipProvider } from '@/components/ui/tooltip'
import './index.css'

import { toast } from 'sonner'
import { QueryCache } from '@tanstack/react-query'
import { AppErrorCode, isAppError } from './types/error'
import i18n, { i18nReady } from './i18n/config'
import { TRANSIT_REFRESH_MS } from './config/data'
import { initHistoryDepth } from './lib/history'
import { refreshReplacedBuilds } from './lib/dataBuild'
import { pruneDeviceCache, refreshDeviceCacheWhenUnmetered } from './lib/deviceCache'

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (!isAppError(error)) return;
      // 404s and upstream errors already render an inline error state.
      if (error.status === 404) return;
      if (error.isUpstream === false || error.code === AppErrorCode.NETWORK_ERROR) {
        toast.error(i18n.t(error.code === AppErrorCode.NETWORK_ERROR ? 'errors.network' : 'errors.generic'));
      }
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: TRANSIT_REFRESH_MS,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
})

initHistoryDepth()
pruneDeviceCache()
refreshDeviceCacheWhenUnmetered(queryClient)
refreshReplacedBuilds(queryClient)

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('index.html has no #root element')

void i18nReady.finally(() => ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          scriptProps={{ type: 'application/json' }}
        >
          <TooltipProvider delay={300}>
            <App />
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
))
