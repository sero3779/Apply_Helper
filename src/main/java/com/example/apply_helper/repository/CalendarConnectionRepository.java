package com.example.apply_helper.repository;

import com.example.apply_helper.entity.CalendarConnection;
import com.example.apply_helper.enums.CalendarProvider;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface CalendarConnectionRepository
        extends JpaRepository<CalendarConnection, Long> {

    Optional<CalendarConnection> findByProviderAndProviderAccountId(
            CalendarProvider provider,
            String providerAccountId
    );
}
