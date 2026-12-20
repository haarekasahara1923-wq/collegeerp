# CollegeOS Deployment Guide (Vercel + Neon + Cloudinary + Razorpay + Resend)

1. **Neon PostgreSQL**: Create a Neon project (`ap-south-1` Mumbai recommended), copy `DATABASE_URL`, and run `npm run db:push`.
2. **Seed Platform Owner**: Set `DOOPER_ADMIN_PATH`, `DOOPER_ADMIN_EMAIL`, and `DOOPER_ADMIN_PASSWORD_HASH`, then run `npm run dooper:seed`.
3. **Cloudinary**: Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
4. **Razorpay**: Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and configure webhook URL `https://your-domain/api/razorpay/webhook` for `payment.captured`, `payment.failed`, `refund.processed`.
5. **Resend**: Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
6. **Vercel**: Connect GitHub repo, add all `.env.example` variables, and deploy (`npm run build`).
