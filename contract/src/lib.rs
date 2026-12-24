#![no_std]
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, BytesN, Env};

/// 0:未登録 1:登録済み・未融資 2:融資済み 3:取消
#[contracttype]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u32)]
pub enum Status {
    Unregistered = 0,
    RegisteredUnfinanced = 1,
    Financed = 2,
    Cancelled = 3,
}

#[contracttype]
#[derive(Clone)]
pub struct Entry {
    pub lender: Address,
    pub status: Status,
}

#[contracttype]
pub enum Key {
    Inv(BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Error {
    DuplicateFinancing = 1,
    Forbidden = 2,
    InvalidStatus = 3,
}

#[contract]
pub struct InvoiceRegistry;

#[contractimpl]
impl InvoiceRegistry {
    /// 請求書フィンガープリント(sha256)の状態を照会する。誰でも呼べる。
    pub fn query(env: Env, fp: BytesN<32>) -> Status {
        env.storage()
            .persistent()
            .get::<Key, Entry>(&Key::Inv(fp))
            .map(|e| e.status)
            .unwrap_or(Status::Unregistered)
    }

    /// 登録/状態更新。lender本人の署名が必要。
    /// 既に融資済みの請求書を別の貸し手が登録しようとすると DuplicateFinancing。
    pub fn register(env: Env, fp: BytesN<32>, lender: Address, status: Status) -> Result<(), Error> {
        lender.require_auth();
        if status == Status::Unregistered {
            return Err(Error::InvalidStatus);
        }
        let key = Key::Inv(fp);
        if let Some(cur) = env.storage().persistent().get::<Key, Entry>(&key) {
            if cur.status == Status::Financed {
                if cur.lender != lender {
                    return Err(if status == Status::Financed {
                        Error::DuplicateFinancing
                    } else {
                        Error::Forbidden
                    });
                }
                if status == Status::Financed {
                    return Err(Error::DuplicateFinancing);
                }
            }
        }
        env.storage().persistent().set(&key, &Entry { lender, status });
        Ok(())
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Env};

    fn setup() -> (Env, InvoiceRegistryClient<'static>, BytesN<32>) {
        let env = Env::default();
        env.mock_all_auths();
        let id = env.register(InvoiceRegistry, ());
        let c = InvoiceRegistryClient::new(&env, &id);
        let fp = BytesN::from_array(&env, &[7u8; 32]);
        (env, c, fp)
    }

    #[test]
    fn unregistered_then_financed() {
        let (env, c, fp) = setup();
        assert_eq!(c.query(&fp), Status::Unregistered);
        let a = Address::generate(&env);
        c.register(&fp, &a, &Status::Financed);
        assert_eq!(c.query(&fp), Status::Financed);
    }

    #[test]
    fn duplicate_financing_blocked() {
        let (env, c, fp) = setup();
        let (a, b) = (Address::generate(&env), Address::generate(&env));
        c.register(&fp, &a, &Status::Financed);
        assert_eq!(
            c.try_register(&fp, &b, &Status::Financed),
            Err(Ok(Error::DuplicateFinancing))
        );
    }

    #[test]
    fn only_original_lender_can_cancel() {
        let (env, c, fp) = setup();
        let (a, b) = (Address::generate(&env), Address::generate(&env));
        c.register(&fp, &a, &Status::Financed);
        assert_eq!(c.try_register(&fp, &b, &Status::Cancelled), Err(Ok(Error::Forbidden)));
        c.register(&fp, &a, &Status::Cancelled);
        assert_eq!(c.query(&fp), Status::Cancelled);
    }
}
