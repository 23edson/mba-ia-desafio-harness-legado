import { Router } from 'express'
import type { StatsService } from '../../services/stats-service'
import { requireAuth, requireRole } from '../middlewares/auth'

export function createStatsRouter(statsService: StatsService) {
  const router = Router()

  router.get('/', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      res.json(await statsService.getSummary())
    } catch (err) {
      next(err)
    }
  })

  return router
}
