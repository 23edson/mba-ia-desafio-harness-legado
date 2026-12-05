import type { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { AppError } from '../domain/errors'
import { HttpError, errorHandler } from './errors'

function fakeRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      res.statusCode = code
      return res
    },
    json(payload: unknown) {
      res.body = payload
      return res
    },
  }
  return res
}

describe('errorHandler', () => {
  it('mapeia AppError e HttpError preservando status, code e message', () => {
    const res1 = fakeRes()
    errorHandler(new AppError(404, 'not_found', 'Chamado não encontrado'), {} as Request, res1 as unknown as Response, vi.fn())
    expect(res1.statusCode).toBe(404)
    expect(res1.body).toEqual({ error: 'not_found', message: 'Chamado não encontrado' })

    const res2 = fakeRes()
    errorHandler(new HttpError(401, 'unauthorized', 'Token ausente'), {} as Request, res2 as unknown as Response, vi.fn())
    expect(res2.statusCode).toBe(401)
    expect(res2.body).toEqual({ error: 'unauthorized', message: 'Token ausente' })
  })

  it('mapeia MulterError e JSON invalido com contratos fixos', () => {
    const resMulter = fakeRes()
    const multerErr = Object.assign(new Error('Arquivo inválido'), { name: 'MulterError' })
    errorHandler(multerErr, {} as Request, resMulter as unknown as Response, vi.fn())
    expect(resMulter.statusCode).toBe(422)
    expect(resMulter.body).toEqual({ error: 'validation_error', message: 'Arquivo inválido' })

    const resParse = fakeRes()
    const parseErr = Object.assign(new Error('bad json'), { type: 'entity.parse.failed' })
    errorHandler(parseErr, {} as Request, resParse as unknown as Response, vi.fn())
    expect(resParse.statusCode).toBe(400)
    expect(resParse.body).toEqual({ error: 'bad_request', message: 'JSON inválido' })
  })
})
