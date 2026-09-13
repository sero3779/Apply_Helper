package com.example.apply_helper.client;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Component
public class GoogleOAuthTokenClient {

    private static final String REVOCATION_URI = "https://oauth2.googleapis.com/revoke";

    private final RestClient restClient;
    private final String tokenUri;
    private final String clientId;
    private final String clientSecret;

    @Autowired
    public GoogleOAuthTokenClient(ClientRegistrationRepository registrations) {
        this(registrations, RestClient.builder());
    }

    GoogleOAuthTokenClient(
            ClientRegistrationRepository registrations,
            RestClient.Builder restClientBuilder
    ) {
        ClientRegistration google = registrations.findByRegistrationId("google");
        this.restClient = restClientBuilder.build();
        this.tokenUri = google.getProviderDetails().getTokenUri();
        this.clientId = google.getClientId();
        this.clientSecret = google.getClientSecret();
    }

    public RefreshedAccessToken refresh(String refreshToken) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("client_id", clientId);
        form.add("client_secret", clientSecret);
        form.add("grant_type", "refresh_token");
        form.add("refresh_token", refreshToken);

        try {
            GoogleTokenResponse response = restClient.post()
                    .uri(tokenUri)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(GoogleTokenResponse.class);
            if (response == null
                    || response.accessToken() == null
                    || response.expiresIn() == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Google 액세스 토큰 갱신 응답이 올바르지 않습니다."
                );
            }

            return new RefreshedAccessToken(
                    response.accessToken(),
                    LocalDateTime.now(ZoneOffset.UTC).plusSeconds(response.expiresIn())
            );
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().is4xxClientError()) {
                throw new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Google 연결을 갱신할 수 없습니다. 다시 연결해 주세요."
                );
            }
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Google 인증 서버 요청에 실패했습니다."
            );
        } catch (RestClientException exception) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Google 인증 서버 요청에 실패했습니다."
            );
        }
    }

    public void revoke(String token) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("token", token);

        try {
            restClient.post()
                    .uri(REVOCATION_URI)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 400) {
                return;
            }
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Google 연결 해제 요청에 실패했습니다."
            );
        } catch (RestClientException exception) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Google 연결 해제 요청에 실패했습니다."
            );
        }
    }

    public record RefreshedAccessToken(
            String accessToken,
            LocalDateTime expiresAt
    ) {
    }

    private record GoogleTokenResponse(
            @JsonProperty("access_token") String accessToken,
            @JsonProperty("expires_in") Long expiresIn
    ) {
    }
}
