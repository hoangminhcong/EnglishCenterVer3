package englishcenter;

import java.time.Clock;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.cors.allowed-origins=http://localhost:5173,http://localhost:5174")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BackendApplicationTests {

	@Test
	void contextLoadsWithVietnamBusinessTime(@Autowired Clock clock) {
		assertThat(clock.getZone().getId()).isEqualTo("Asia/Ho_Chi_Minh");
	}

	@Test
	void unmatchedRoutesReturnApiErrorsBeforeMvc(@Autowired MockMvc mvc) throws Exception {
		mvc.perform(get("/unmapped"))
				.andExpect(status().isUnauthorized())
				.andExpect(header().string("WWW-Authenticate", "Bearer"))
				.andExpect(jsonPath("$.statusCode").value(401))
				.andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
		mvc.perform(get("/unmapped").with(user("staff").roles("ADMIN")))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.statusCode").value(403))
				.andExpect(jsonPath("$.code").value("FORBIDDEN"));
	}

	@Test
	void preflightChecksPortalOriginBeforeAuthentication(@Autowired MockMvc mvc) throws Exception {
		for (var origin : new String[] {"http://localhost:5173", "http://localhost:5174"}) {
			mvc.perform(options("/accounts").header("Origin", origin)
					.header("Access-Control-Request-Method", "PATCH")
					.header("Access-Control-Request-Headers", "Authorization, Idempotency-Key"))
				.andExpect(status().isOk())
				.andExpect(header().string("Access-Control-Allow-Origin", origin))
				.andExpect(header().string("Access-Control-Allow-Credentials", "true"));
		}
		mvc.perform(options("/accounts").header("Origin", "https://outside.example")
				.header("Access-Control-Request-Method", "GET"))
			.andExpect(status().isForbidden())
			.andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
	}

}
