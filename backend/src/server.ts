import 'dotenv/config';
import app from './app';

if (!process.env.JWT_SECRET?.trim()) {
  throw new Error('JWT_SECRET is required. Set a strong, unique secret in the deployment environment.');
}

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});