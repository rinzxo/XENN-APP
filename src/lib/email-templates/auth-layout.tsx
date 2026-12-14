import * as React from 'react'
import { Body, Container, Head, Heading, Html, Img, Preview, Section, Text } from '@react-email/components'
import logo from '@/assets/xensyisme-logo.png.asset.json'

const palette = { paper: '#ffffff', ink: '#17191c', muted: '#62676e', mint: '#3DBE9A', panel: '#effaf6', line: '#e4e8e6' }

export function AuthEmailLayout({ title, description, token, children }: {
  title: string; description: string; token?: string; children?: React.ReactNode
}) {
  return (
    <Html lang="id" dir="ltr">
      <Head />
      <Preview>{title} — Xensyisme</Preview>
      <Body style={{ backgroundColor: palette.paper, fontFamily: 'Arial, sans-serif', color: palette.ink }}>
        <Container style={{ maxWidth: '480px', padding: '36px 24px' }}>
          <Img src={new URL(logo.url, 'https://xensyismesupply.web.id').href} alt="Xensyisme" width="64" height="64" style={{ margin: '0 auto 16px', borderRadius: '8px' }} />
          <Text style={{ textAlign: 'center', color: palette.muted, fontSize: '13px', margin: '0 0 32px' }}>Xensyisme Notifikasi</Text>
          <Heading style={{ fontSize: '24px', lineHeight: '1.3', margin: '0 0 16px' }}>{title}</Heading>
          <Text style={{ fontSize: '15px', lineHeight: '1.7', color: palette.muted }}>{description}</Text>
          {token !== undefined && <Section style={{ backgroundColor: palette.panel, border: `1px solid ${palette.mint}`, borderRadius: '8px', margin: '24px 0', padding: '22px 12px' }}>
            <Text style={{ textAlign: 'center', fontFamily: 'Courier New, monospace', fontSize: '32px', fontWeight: 'bold', margin: '0', color: palette.ink }}>{token}</Text>
          </Section>}
          {children}
          <Text style={{ fontSize: '13px', lineHeight: '1.7', color: palette.muted }}>Jangan bagikan kode ini kepada siapa pun, termasuk pihak yang mengaku sebagai admin. Jika kamu tidak meminta email ini, abaikan saja.</Text>
          <Text style={{ borderTop: `1px solid ${palette.line}`, paddingTop: '20px', marginTop: '28px', color: palette.muted, fontSize: '12px' }}>XENSYISME · xensyismesupply.web.id</Text>
        </Container>
      </Body>
    </Html>
  )
}