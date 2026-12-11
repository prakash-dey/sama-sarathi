//! Fan-out of `SystemEvent`s to every subscriber; senders whose receiver is gone are dropped.

use saarthi_contracts::SystemEvent;
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};

#[derive(Clone, Default)]
pub struct EventBroadcaster {
    subscribers: Arc<Mutex<Vec<Sender<SystemEvent>>>>,
}

impl EventBroadcaster {
    pub fn subscribe(&self, sender: Sender<SystemEvent>) {
        if let Ok(mut subscribers) = self.subscribers.lock() {
            subscribers.push(sender);
        }
    }

    pub fn emit(&self, event: &SystemEvent) {
        if let Ok(mut subscribers) = self.subscribers.lock() {
            subscribers.retain(|subscriber| subscriber.send(event.clone()).is_ok());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::channel;

    #[test]
    fn delivers_to_all_and_drops_closed_receivers() {
        let broadcaster = EventBroadcaster::default();
        let (first_sender, first_receiver) = channel();
        let (second_sender, second_receiver) = channel();
        broadcaster.subscribe(first_sender);
        broadcaster.subscribe(second_sender);
        drop(second_receiver);
        broadcaster.emit(&SystemEvent::LearnerInput { at: 1 });
        broadcaster.emit(&SystemEvent::LearnerInput { at: 2 });
        assert_eq!(first_receiver.try_iter().count(), 2);
        assert_eq!(broadcaster.subscribers.lock().map(|subscribers| subscribers.len()).unwrap_or(0), 1);
    }
}
