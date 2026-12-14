import { beforeEach, describe, expect, it, vi } from 'vitest'

const capture = vi.hoisted(() => ({ options: null as any }))
vi.mock('@lovable.dev/email-js', () => ({
  createAuthEmailHandler: (options: unknown) => {
    capture.options = options
    return () => new Response('ok')
  },
}))
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }))
import { Route } from '@/routes/lovable/email/auth/webhook'

describe('Auth email token dispatch', () => {
  beforeEach(() => {
    const route = Route as unknown as { server: { handlers: { POST: (input: { request: Request }) => Response } } }
    route.server.handlers.POST({ request: new Request('https://xensyismesupply.web.id/lovable/email/auth/webhook', { method: 'POST' }) })
  })
  it('passes the issued signup code instead of a browser verification link', () => {
    const email = capture.options.emails.signup.render({ email: 'user@example.test', token: '654321', url: 'https://example.test/verify' })
    expect(email.props.token).toBe('654321')
    expect(email.props).not.toHaveProperty('confirmationUrl')
  })
  it('passes the issued recovery code instead of a browser reset link', () => {
    const email = capture.options.emails.recovery.render({ token: '987654', url: 'https://example.test/reset' })
    expect(email.props.token).toBe('987654')
    expect(email.props).not.toHaveProperty('confirmationUrl')
  })
  it('keeps every auth action available', () => {
    expect(Object.keys(capture.options.emails).sort()).toEqual(['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'reauthentication'].sort())
  })
})