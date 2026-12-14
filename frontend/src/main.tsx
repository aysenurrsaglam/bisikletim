import { Stats } from './ui'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import '@fontsource-variable/inter/index.css'
import { client } from './api'
import { ReportForm } from './ReportForm'
import { Home, Login, MapPage, PublicLayout } from './Public'
import { Panel, Dashboard, Personnel } from './Panel'
import { Records, Details } from './Records'
import CityMap from './Map'
import './styles.css'
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="harita" element={<MapPage />} />
          <Route path="bildir" element={<ReportForm />} />
          <Route path="giris" element={<Login />} />
        </Route>
        <Route path="panel" element={<Panel />}>
          <Route index element={<Dashboard />} />
          <Route path="reports" element={<Records />} />
          <Route path="reports/new" element={<ReportForm supervisor />} />
          <Route path="reports/:id" element={<Details />} />
          <Route path="tasks" element={<Records mode="tasks" />} />
          <Route path="tasks/:id" element={<Details />} />
          <Route path="history" element={<Records mode="history" />} />
          <Route path="analytics" element={<Dashboard analysis />} />
          <Route path="users" element={<Personnel />} />
          <Route
            path="map"
            element={
              <>
                <Stats />
                <CityMap />
              </>
            }
          />
        </Route>
        <Route
          path="*"
          element={
            <div className="blank">
              Sayfa bulunamadı.
              <Link className="btn" to="/">
                Ana Sayfa
              </Link>
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
    <Toaster richColors position="top-center" />
  </QueryClientProvider>,
)
