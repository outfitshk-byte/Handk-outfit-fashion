# H&K Outfits POS

Billing, inventory, barcodes, returns, and receipts for H&K Outfits.

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Cloud sync uses the H&K Firebase project `hk-outfiter`. Sign-in is Firebase Authentication for that project.

| Role | Name | Email |
| --- | --- | --- |
| Owner | Ilyas Khan | ilyas@hkoutfits.com |
| Manager | Ayesha Malik | ayesha@hkoutfits.com |
| Cashier | Hamza Ali | hamza@hkoutfits.com |
| Salesman | Talha | talha@hkoutfits.com |

To sync across devices, create an H&K Firebase project and copy `env.local.example` to `.env.local`.
