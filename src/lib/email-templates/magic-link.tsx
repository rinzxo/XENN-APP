import * as React from 'react'
import { AuthEmailLayout } from './auth-layout'

interface Props { token: string; siteName?: string; siteUrl?: string; recipient?: string; oldEmail?: string; email?: string; newEmail?: string }

export const MagicLinkEmail = ({ token }: Props) => (
  <AuthEmailLayout title="Kode Masuk" description="Masukkan kode berikut untuk masuk ke akun Xensyisme kamu." token={token} />
)

export default MagicLinkEmail
