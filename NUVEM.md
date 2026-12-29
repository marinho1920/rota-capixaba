# Ligar a conta e o save na nuvem (Firebase, plano gratuito)

1. Em console.firebase.google.com, crie um projeto (ex.: rota-capixaba).
2. Authentication → Método de login → ative **E-mail/senha**.
3. Authentication → Configurações → Política de senha: exija 10 caracteres, maiúscula, minúscula, número e especial.
4. Firestore Database → Criar banco (modo produção, região southamerica-east1).
5. Firestore → Regras: cole o conteúdo de `firestore.rules` e publique.
6. Configurações do projeto → Geral: copie a **Chave de API da Web** e o **ID do projeto**
   e coloque em `const NUVEM` no `index.html`.

A chave web pode ficar no código. Nunca coloque no repositório uma chave de conta de serviço (arquivo JSON privado).
