import { describe, it, expect, beforeEach, vi } from 'vitest';

// mock axios instance — ทดสอบเฉพาะ service layer ไม่ต้องมี backend จริง
const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn<() => Promise<unknown>>(),
  postMock: vi.fn<() => Promise<unknown>>(),
}));
vi.mock('@/services/api', () => ({
  default: { get: getMock, post: postMock },
}));

import { downloadImportTemplate, previewImportJob, startImportJob } from '@/services/student';

describe('downloadImportTemplate', () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it('เรียก GET /api/import-student-template ด้วย responseType blob (ต้องมี prefix /api)', async () => {
    const fakeXlsx = { type: 'application/octet-stream' } as Blob;
    getMock.mockResolvedValue(fakeXlsx);

    const result = await downloadImportTemplate();

    expect(getMock).toHaveBeenCalledTimes(1);
    // 🔍 path ต้องขึ้นต้น /api (บทเรียน `.agents/skills/testing/references/vitest-frontend.md` — ลืม prefix แล้วได้ 404) + ต้องเป็น blob (ไฟล์ binary)
    expect(getMock).toHaveBeenCalledWith('/api/import-student-template', { responseType: 'blob' });
    expect(result).toBe(fakeXlsx);
  });
});

describe('previewImportJob', () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it('เรียก GET /api/import-jobs/{id}/preview แบบ noCache', async () => {
    const fake = { job_id: 7, rows: [] };
    getMock.mockResolvedValue(fake);

    const result = await previewImportJob(7);

    expect(getMock).toHaveBeenCalledWith('/api/import-jobs/7/preview', { noCache: true });
    expect(result).toBe(fake);
  });
});

describe('startImportJob', () => {
  beforeEach(() => {
    postMock.mockReset();
  });

  it('ส่ง selected_rows เมื่อผู้ใช้เลือกแถวจาก dry-run', async () => {
    postMock.mockResolvedValue({ id: 7, status: 'QUEUED' });

    await startImportJob(7, [1, 3]);

    expect(postMock).toHaveBeenCalledWith('/api/start-import-job/7', { selected_rows: [1, 3] });
  });

  it('ไม่ส่ง body เมื่อไม่ได้เลือก (legacy = นำเข้าทั้งไฟล์)', async () => {
    postMock.mockResolvedValue({ id: 7, status: 'QUEUED' });

    await startImportJob(7);

    expect(postMock).toHaveBeenCalledWith('/api/start-import-job/7', undefined);
  });
});
