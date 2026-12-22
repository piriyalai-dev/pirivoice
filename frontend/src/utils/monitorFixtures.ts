import type {
  MonitorApm,
  MonitorBackups,
  MonitorDb,
  MonitorDiagnostics,
  MonitorHealth,
  MonitorHostSeries,
  MonitorProbes,
  MonitorSnapshot,
} from '@/types/monitor'

/**
 * 🧪 ชุดข้อมูลสังเคราะห์สำหรับ unit/component test ของหน้าสถานะเซิร์ฟเวอร์
 * ห้าม import ไฟล์นี้ในโค้ด runtime ของ production
 */
export function makeMonitorHealthFixture(overrides: Partial<MonitorHealth> = {}): MonitorHealth {
  return {
    status: 'ok',
    data_available: true,
    stale: false,
    updated_at: '2026-12-21T12:46:11.075798+00:00',
    cpu_pct: 28.69,
    mem_pct: 31.31,
    disk_pct: 20.9,
    api_p95_ms: 90.3,
    containers_running: 45,
    containers_exited: 42,
    containers_total: 87,
    issues: [],
    spark: {
      cpu: [24.6, 19.2, 21.3, 59.4, 63.0, 44.9, 31.2, 27.0],
      mem: [31.6, 31.7, 34.9, 39.6, 43.1, 32.5, 31.3, 31.4],
      disk: [20.9, 20.9, 20.9, 20.9, 20.9, 20.9, 20.9, 20.9],
      api: [28.1, 23.0, 70.2, 91.4, 49.3, 112.9, 34.4, 30.2],
    },
    ...overrides,
  }
}

export function makeMonitorSnapshotFixture(
  overrides: Partial<MonitorSnapshot> = {},
): MonitorSnapshot {
  const baseHost = {
    ts: '2026-12-21T12:46:11.075798+00:00',
    uptime_seconds: 5444884.95,
    cpu_pct: 28.69,
    per_core: [
      { core: 0, pct: 26.53 },
      { core: 1, pct: 26.98 },
      { core: 2, pct: 27.93 },
      { core: 3, pct: 30.79 },
    ],
    cpu_user: 18.16,
    cpu_system: 10.53,
    cpu_iowait: 0.07,
    cpu_steal: 0.0,
    load1: 2.51,
    load5: 1.94,
    load15: 1.93,
    mem_total: 12541485056,
    mem_used: 3927044096,
    mem_available: 8276180992,
    mem_cache: 2021474304,
    swap_total: 8589930496,
    swap_used: 44572672,
    swap_in_bps: 0,
    swap_out_bps: 0,
    net_rx_bps: 475651.2,
    net_tx_bps: 17745.5,
    io_read_bps: 2456.9,
    io_write_bps: 124484.1,
    io_read_iops: 0.4,
    io_write_iops: 20.8,
    disks: [
      {
        source: '/dev/sda1',
        mount: '/',
        fstype: 'ext4',
        total_bytes: 206900281344,
        used_bytes: 43238727680,
        free_bytes: 163644776448,
        used_pct: 20.9,
        inode_pct: 2.42,
      },
      {
        source: '/dev/sda1',
        mount: '/etc/hosts',
        fstype: 'ext4',
        total_bytes: 206900281344,
        used_bytes: 43238727680,
        free_bytes: 163644776448,
        used_pct: 20.9,
        inode_pct: 2.42,
      },
    ],
    net: [
      {
        iface: 'eth0',
        rx_bps: 475584.0,
        tx_bps: 17678.3,
        rx_total: 284088329,
        tx_total: 13475503,
        rx_drops: 0,
        tx_drops: 0,
        rx_errs: 0,
        tx_errs: 0,
      },
    ],
    tcp: {
      established: 2,
      syn_sent: 0,
      time_wait: 11,
      listen: 2,
      total: 15,
    },
    fd_open: 6848,
    fd_max: 1048576,
    oom_kills: 19,
    reboot_required: false,
    ntp_synced: true,
  }

  return {
    updated_at: '2026-12-21T12:46:11.075798+00:00',
    stale: false,
    host: { ...baseHost, ...overrides.host },
    containers: overrides.containers ?? [
      {
        id: 'c-1',
        full_id: 'c-1-full',
        name: 'pirivoice_staging_app_backend.1.abc',
        image: 'pirivoice/backend:1.0',
        image_id: 'img-1',
        state: 'running',
        status_text: 'Up 1 hour (healthy)',
        health: 'healthy',
        exit_code: 0,
        oom_killed: false,
        restart_count: 0,
        started_at: '2026-12-21T11:24:30Z',
        finished_at: '0001-01-01T00:00:00Z',
        stack: 'pirivoice_staging_app',
        project: null,
        service: 'pirivoice_staging_app_backend',
        cpu_pct: 1.37,
        mem_used: 79810560,
        mem_limit: 12541485056,
        mem_pct: 0.64,
        net_rx: 441614,
        net_tx: 650526,
        blk_read: 0,
        blk_write: 0,
        pids: 7,
        restarts_24h: 0,
      },
      {
        id: 'c-2',
        full_id: 'c-2-full',
        name: 'pirivoice_staging_app_backend.2.def',
        image: 'pirivoice/backend:1.0',
        image_id: 'img-1',
        state: 'exited',
        status_text: 'Exited (137) 1 hour ago',
        health: null,
        exit_code: 137,
        oom_killed: false,
        restart_count: 0,
        started_at: '2026-12-21T11:13:30Z',
        finished_at: '2026-12-21T11:24:42Z',
        stack: 'pirivoice_staging_app',
        project: null,
        service: 'pirivoice_staging_app_backend',
        cpu_pct: null,
        mem_used: null,
        mem_limit: null,
        mem_pct: null,
        net_rx: 206869,
        net_tx: 322634,
        blk_read: 7311360,
        blk_write: 0,
        pids: null,
        restarts_24h: null,
      },
    ],
    df: overrides.df ?? null,
    host_info: overrides.host_info ?? {
      hostname: 'pirivoice-node-01',
      os_name: 'Ubuntu 24.04.1 LTS',
      kernel: '6.8.0-49-generic',
      arch: 'x86_64',
      cpu_model: 'AMD EPYC',
      cpu_cores: 6,
      docker_version: '27.3.1',
      docker_api: '1.47',
      docker_name: 'pirivoice-node-01',
    },
    probe: overrides.probe ?? null,
  }
}

export function makeMonitorHostSeriesFixture(
  overrides: Partial<MonitorHostSeries> = {},
): MonitorHostSeries {
  return {
    window: overrides.window ?? '15m',
    resolution_seconds: 15,
    timestamps: [
      '2026-12-21T12:31:00Z',
      '2026-12-21T12:36:00Z',
      '2026-12-21T12:41:00Z',
      '2026-12-21T12:46:06Z',
    ],
    cpu: [20.5, 42.1, 63.0, 27.0],
    cpu_user: [13.2, 30.0, 48.0, 17.5],
    cpu_system: [7.2, 12.0, 14.8, 9.4],
    cpu_iowait: [0.1, 0.1, 0.2, 0.1],
    cpu_steal: [0, 0, 0, 0],
    load1: [1.5, 2.2, 2.8, 2.5],
    mem_used: [3_900_000_000, 4_100_000_000, 4_200_000_000, 3_927_044_096],
    mem_total: [12_541_485_056, 12_541_485_056, 12_541_485_056, 12_541_485_056],
    mem_cache: [2_000_000_000, 2_010_000_000, 2_020_000_000, 2_021_474_304],
    swap_used: [44_572_672, 44_572_672, 44_572_672, 44_572_672],
    swap_total: [8_589_930_496, 8_589_930_496, 8_589_930_496, 8_589_930_496],
    net_rx_bps: [240_000, 520_000, 380_000, 475_651],
    net_tx_bps: [12_000, 28_000, 16_000, 17_745],
    io_read_bps: [1024, 4096, 2048, 2456],
    io_write_bps: [65_536, 262_144, 128_000, 124_484],
    disk_max_used_pct: [20.9, 20.9, 20.9, 20.9],
    disk_free_bytes: [163_644_800_000, 163_644_790_000, 163_644_780_000, 163_644_776_448],
    per_core: null,
    disk_forecast_days: null,
    ...overrides,
  }
}

export function makeMonitorProbesFixture(overrides: Partial<MonitorProbes> = {}): MonitorProbes {
  return {
    items: [
      {
        target: 'web_home',
        ts: '2026-12-21T12:46:11Z',
        ok: true,
        status: 200,
        latency_ms: 42.1,
        ssl_days_left: null,
        error: null,
      },
      {
        target: 'api_health',
        ts: '2026-12-21T12:46:11Z',
        ok: true,
        status: 200,
        latency_ms: 19.4,
        ssl_days_left: null,
        error: null,
      },
      {
        target: 'backend_health',
        ts: '2026-12-21T12:46:11Z',
        ok: true,
        status: 200,
        latency_ms: 12.8,
        ssl_days_left: 62,
        error: null,
      },
    ],
    ...overrides,
  }
}

export function makeMonitorDiagnosticsFixture(
  overrides: Partial<MonitorDiagnostics> = {},
): MonitorDiagnostics {
  return {
    items: [
      {
        code: 'backup_stale',
        severity: 'warn',
        title: 'ผ่านไป 34 ชม. นับจากสำรองข้อมูลล่าสุด',
        detail: 'รอบล่าสุดสำเร็จ · ตรวจว่าตั้งให้รันทุกกี่วัน',
        action_tab: 'jobs',
      },
    ],
    ...overrides,
  }
}

export function makeMonitorBackupsFixture(overrides: Partial<MonitorBackups> = {}): MonitorBackups {
  return {
    items: [
      {
        id: 1,
        ts: '2026-12-20T02:00:00Z',
        job: 'pg_daily',
        status: 'ok',
        size_bytes: 52_428_800,
        duration_s: 14,
        remote: 'gdrive:backup',
        detail: { exit_code: 0 },
      },
    ],
    ...overrides,
  }
}

export function makeMonitorApmFixture(overrides: Partial<MonitorApm> = {}): MonitorApm {
  return {
    window: '15m',
    requests: 14,
    rps: 0.02,
    peak_rps: 0.5,
    errors_4xx: 1,
    errors_5xx: 0,
    error_rate: 7.14,
    p50_ms: 8.2,
    p95_ms: 10.0,
    p99_ms: 21.4,
    eventloop_max_ms: 5.2,
    eventloop_avg_ms: 0.8,
    percentile_window_hours: 1,
    timestamps: ['2026-12-21T12:31:00Z', '2026-12-21T12:46:00Z'],
    series_p50: [7.5, 8.2],
    series_p95: [9.8, 10.0],
    series_p99: [18.0, 21.4],
    volume: [6, 8],
    endpoints: [{ path: '/api/health', count: 14, errors: 1, avg_ms: 9.1, max_ms: 24.0 }],
    ...overrides,
  }
}

export function makeMonitorDbFixture(overrides: Partial<MonitorDb> = {}): MonitorDb {
  return {
    connections: {
      active: 1,
      idle: 7,
      idle_in_transaction: 0,
      total: 8,
      max_connections: 100,
      pool_size: 8,
      pool_idle: 7,
      pool_max: 20,
    },
    cache_hit_ratio: 93.74,
    locks: [],
    long_queries: [],
    top_queries: [],
    tables: [],
    ...overrides,
  }
}
