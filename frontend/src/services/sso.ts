import api from './api';

export interface SsoTicketResponse {
  ticket: string;
  redirect_origin: string;
}

// ขอ SSO ticket แบบใช้ครั้งเดียว สำหรับข้ามไป Pixel Stand (Zero-Click SSO)
export async function requestPixelTicket(): Promise<SsoTicketResponse> {
  return (await api.post('/api/sso/ticket')) as SsoTicketResponse;
}
