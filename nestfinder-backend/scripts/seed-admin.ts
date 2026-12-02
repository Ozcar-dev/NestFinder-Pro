import mongoose from 'mongoose'
import { connectDB } from '../src/config/database.js'
import { env } from '../src/config/keys.js'
import logger from '../src/config/logger.js'
import User from '../src/models/user.model.js'

// Creates the admin account (run once): npm run seed:admin
const seedAdmin = async () => {
  try {
    await connectDB()

    // No hardcoded fallback: running this without a password set would create
    // an admin anyone could guess. Fail instead.
    if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
      throw new Error(
        'Set ADMIN_EMAIL and ADMIN_PASSWORD in .env before seeding (see .env.example). Refusing to create an admin with a guessed password.'
      )
    }

    const adminEmail = env.ADMIN_EMAIL.toLowerCase()
    const adminPassword = env.ADMIN_PASSWORD

    if (await User.exists({ email: adminEmail })) {
      logger.info('Admin user already exists')
    } else {
      const admin = await User.create({
        name: 'Admin',
        email: adminEmail,
        password: adminPassword, // hashed in the User model
        role: 'admin',
        isVerified: true, // admin does not need email verification
      })
      logger.info(`Admin created: ${admin.email} (role: ${admin.role}). You can now log in from the frontend.`)
    }
    await mongoose.disconnect()
    process.exit(0)
  } catch (error) {
    logger.error({ err: error }, 'Seeder error')
    process.exit(1)
  }
}

void seedAdmin()
