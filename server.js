const express = require('express');
const cors    = require('cors');
const fetch   = require('node-fetch');

const app = express();
app.use(cors());
app.use(express.json());

const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN || 'APP_USR-7647928507130812-061418-ed61575fd3f58bd99c683a04602cbaed-3033305064';

// Checkout Pro (redireciona ao Mercado Pago) — mantido como alternativa
app.post('/criar-pagamento', async (req, res) => {
  try {
    const { items, email, frete, orderId } = req.body;
    const allItems = [...items];
    if (frete && frete.preco > 0) {
      allItems.push({ title: `Frete — ${frete.label}`, quantity: 1, unit_price: frete.preco, currency_id: 'BRL' });
    }
    const resp = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${MP_ACCESS_TOKEN}` },
      body: JSON.stringify({
        items: allItems,
        payer: { email },
        payment_methods: { installments: 12 },
        back_urls: {
          success: 'https://norvik-store.vercel.app',
          failure:  'https://norvik-store.vercel.app',
          pending:  'https://norvik-store.vercel.app'
        },
        auto_return: 'approved',
        external_reference: orderId,
        statement_descriptor: 'NORVIK STORE'
      })
    });
    const data = await resp.json();
    if (data.init_point) res.json({ url: data.init_point });
    else res.status(400).json({ error: 'Erro ao criar pagamento', details: data });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// PIX direto via API
app.post('/criar-pix', async (req, res) => {
  try {
    const { total, email, orderId } = req.body;
    const resp = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MP_ACCESS_TOKEN}`,
        'X-Idempotency-Key': orderId
      },
      body: JSON.stringify({
        transaction_amount: total,
        description: 'NORVIK — Acessórios Masculinos',
        payment_method_id: 'pix',
        payer: { email }
      })
    });
    const data = await resp.json();
    if (data.point_of_interaction?.transaction_data) {
      res.json({
        qr_code: data.point_of_interaction.transaction_data.qr_code,
        qr_code_base64: data.point_of_interaction.transaction_data.qr_code_base64,
        payment_id: data.id
      });
    } else {
      res.status(400).json({ error: 'Erro ao criar PIX', details: data });
    }
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// NOVO: Pagamento com cartão direto (Checkout Transparente / Bricks)
app.post('/criar-pagamento-cartao', async (req, res) => {
  try {
    const { token, issuer_id, payment_method_id, installments, email, identificationType, identificationNumber, total, orderId, name } = req.body;

    const resp = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MP_ACCESS_TOKEN}`,
        'X-Idempotency-Key': orderId
      },
      body: JSON.stringify({
        transaction_amount: Number(total),
        token,
        description: 'NORVIK — Acessórios Masculinos',
        installments: Number(installments),
        payment_method_id,
        issuer_id,
        payer: {
          email,
          identification: {
            type: identificationType,
            number: identificationNumber
          }
        },
        external_reference: orderId,
        statement_descriptor: 'NORVIK STORE'
      })
    });

    const data = await resp.json();
    res.json({
      status: data.status,
      status_detail: data.status_detail,
      id: data.id,
      payment_method: data.payment_method_id
    });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/', (req, res) => res.json({ status: 'NORVIK Backend rodando!' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor NORVIK rodando na porta ${PORT}`));
