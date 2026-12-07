import unittest

from app import main as ai_main


class TestAiAgentSecurityHardening(unittest.TestCase):
    def setUp(self):
        ai_main._rate_buckets.clear()
        ai_main._session_rate_buckets.clear()
        ai_main._global_rate_bucket.clear()

    def test_sanitize_message_strips_control_chars(self):
        self.assertEqual(ai_main._sanitize_message("  Xin chào\x00\x07\x1f bạn \n "), "Xin chào bạn")
        self.assertEqual(ai_main._sanitize_message("\x00\x01   "), "")

    def test_per_session_rate_limit_blocks_rotating_ips(self):
        now = 1000.0
        for i in range(ai_main._CHAT_SESSION_RATE_LIMIT):
            self.assertTrue(
                ai_main._check_rate_limit(f"203.0.113.{i}", session_id="shared-session", now=now)
            )
        self.assertFalse(
            ai_main._check_rate_limit("203.0.113.99", session_id="shared-session", now=now)
        )

    def test_global_circuit_breaker_blocks_distributed_flood(self):
        now = 2000.0
        for i in range(ai_main._CHAT_GLOBAL_RATE_LIMIT):
            self.assertTrue(
                ai_main._check_rate_limit(f"198.51.100.{i}", session_id=f"sess-{i}", now=now)
            )
        self.assertFalse(
            ai_main._check_rate_limit("198.51.100.250", session_id="sess-extra", now=now)
        )


if __name__ == "__main__":
    unittest.main()
