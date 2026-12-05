import cors from 'cors'
import express from 'express'
import { env } from '../config/env'
import type { AttachmentService } from '../services/attachment-service'
import type { AuthService } from '../services/auth-service'
import type { HealthService } from '../services/health-service'
import type { StatsService } from '../services/stats-service'
import type { TicketService } from '../services/ticket-service'
import { errorHandler, notFoundHandler } from './errors'
import { createAttachmentsRouter } from './routes/attachments'
import { createAuthRouter } from './routes/auth'
import { createHealthRouter } from './routes/health'
import { createStatsRouter } from './routes/stats'
import { createTicketsRouter } from './routes/tickets'

export type AppDeps = {
  authService: AuthService
  ticketService: TicketService
  attachmentService: AttachmentService
  statsService: StatsService
  healthService: HealthService
}

export function createApp(deps: AppDeps) {
  const app = express()

  app.use(cors({ origin: env.CORS_ORIGIN }))
  app.use(express.json())

  app.use('/api/health', createHealthRouter(deps.healthService))
  app.use('/api/auth', createAuthRouter(deps.authService))
  app.use('/api/tickets', createTicketsRouter(deps.ticketService, deps.attachmentService))
  app.use('/api/attachments', createAttachmentsRouter(deps.attachmentService))
  app.use('/api/stats', createStatsRouter(deps.statsService))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
