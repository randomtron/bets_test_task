jest.mock('../dist/database/create-data-source', () => ({
  createDataSource: () => ({ initialize: async () => ({ destroy: async () => {} }) }),
}));

const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');

test('initializes the application module', async () => {
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    await app.init();
    expect(app.get(AppModule)).toBeInstanceOf(AppModule);
  } finally {
    await app.close();
  }
});
