const express = require('express');
const request = require('supertest');
const bcrypt = require('bcryptjs');

// Mock Prisma DB module before requiring route
const mockCount = jest.fn();
const mockCredentialFindFirst = jest.fn();
const mockFindFirst = jest.fn();
const mockQueryRawUnsafe = jest.fn();
const mockExecuteRawUnsafe = jest.fn();
const mockTransaction = jest.fn();

jest.mock('../db', () => ({
  $queryRawUnsafe: (...args) => mockQueryRawUnsafe(...args),
  $executeRawUnsafe: (...args) => mockExecuteRawUnsafe(...args),
  $transaction: (...args) => mockTransaction(...args),
  systemSetupCredential: {
    count: (...args) => mockCount(...args),
    findFirst: (...args) => mockCredentialFindFirst(...args)
  },
  user: {
    findFirst: (...args) => mockFindFirst(...args)
  }
}));

const systemBootstrapRoutes = require('../routes/systemBootstrapRoutes');

const app = express();
app.use(express.json());
app.use('/api/system', systemBootstrapRoutes);

describe('POST /api/system/verify-setup-key (DB-backed SystemSetupCredential)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFindFirst.mockResolvedValue(null);
    mockTransaction.mockImplementation(async (callback) => callback({
      $queryRawUnsafe: (...args) => mockQueryRawUnsafe(...args),
      $executeRawUnsafe: (...args) => mockExecuteRawUnsafe(...args)
    }));
    mockQueryRawUnsafe.mockResolvedValue([]);
    mockExecuteRawUnsafe.mockResolvedValue(0);
  });

  it('returns 503 when no SystemSetupCredential exists (rejects old hardcoded credentials)', async () => {
    mockCount.mockResolvedValue(0);

    const res = await request(app)
      .post('/api/system/verify-setup-key')
      .send({ username: 'skandinternational', password: 'Admin@123' });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/setup:credentials/i);
  });

  it('returns 401 when credentials do not match DB record', async () => {
    mockCount.mockResolvedValue(1);
    const hash = await bcrypt.hash('MyStrongPass#2026', 10);
    mockCredentialFindFirst.mockResolvedValue({
      id: 'cred-1',
      username: 'consoleadmin',
      passwordHash: hash,
      isActive: true
    });

    const res = await request(app)
      .post('/api/system/verify-setup-key')
      .send({ username: 'consoleadmin', password: 'WrongPassword' });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns 200 and setupToken when valid DB-backed credentials are provided', async () => {
    mockCount.mockResolvedValue(1);
    const hash = await bcrypt.hash('MyStrongPass#2026', 10);
    mockCredentialFindFirst.mockResolvedValue({
      id: 'cred-1',
      username: 'consoleadmin',
      passwordHash: hash,
      isActive: true
    });

    const res = await request(app)
      .post('/api/system/verify-setup-key')
      .send({ username: 'consoleadmin', password: 'MyStrongPass#2026' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.unlocked).toBe(true);
    expect(typeof res.body.setupToken).toBe('string');
  });

  it('allows factory reset with valid console credentials even when the setup session expired', async () => {
    const hash = await bcrypt.hash('MyStrongPass#2026', 10);
    mockCredentialFindFirst.mockResolvedValue({
      id: 'cred-1',
      username: 'consoleadmin',
      passwordHash: hash,
      isActive: true
    });
    mockQueryRawUnsafe.mockResolvedValue([
      { TABLE_NAME: 'users' },
      { TABLE_NAME: '_prisma_migrations' }
    ]);

    const res = await request(app)
      .post('/api/system/reset-database')
      .send({ username: 'consoleadmin', password: 'MyStrongPass#2026' });

    expect(res.status).toBe(200);
    expect(res.body.reset).toBe(true);
    expect(res.body.tablesCleared).toBe(1);
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockExecuteRawUnsafe).toHaveBeenCalledWith('DELETE FROM `users`');
  });

  it('does not start a factory reset when the console credentials are invalid', async () => {
    const hash = await bcrypt.hash('MyStrongPass#2026', 10);
    mockCredentialFindFirst.mockResolvedValue({
      id: 'cred-1',
      username: 'consoleadmin',
      passwordHash: hash,
      isActive: true
    });

    const res = await request(app)
      .post('/api/system/reset-database')
      .send({ username: 'consoleadmin', password: 'WrongPassword' });

    expect(res.status).toBe(401);
    expect(res.body.reset).not.toBe(true);
    expect(mockTransaction).not.toHaveBeenCalled();
  });
});
